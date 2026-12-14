import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { MUTATION_HEADER, PATH_HEADER } from "@/lib/modules/read-only-headers";
import {
  isPublicMarketingPath,
  PUBLIC_PAGE_CACHE,
} from "@/lib/landing/public-cache";

/** Métodos que não alteram nada. */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
/**
 * Escritas que não afrouxam o modo suporte. O login (e o desbloqueio, que é
 * o mesmo POST) substitui o cookie de sessão. Recuperar senha é público e
 * não usa a sessão de suporte. O logout apaga a marca.
 */
const SUPPORT_WRITE_ALLOWLIST = new Set([
  "/api/auth/logout",
  "/api/auth/login",
  "/api/auth/password-reset/request",
  "/api/auth/password-reset/confirm",
]);

/**
 * Modo suporte do Master da LeadForge (Feature-030): somente leitura. Com o
 * cookie-marca `lp_support` E o cookie de sessão, toda escrita é recusada
 * aqui, antes de qualquer rota — segunda camada além da recusa em
 * `requirePermission`. A marca é obrigatória para a sessão de suporte valer
 * (`getCurrentUser`), então apagá-la encerra a sessão em vez de liberar
 * escrita. Sem `blog_session` a marca está órfã: o middleware só a ignora
 * (não apaga cookie). Quem limpa é o logout, chamado pela tela de login.
 */
export function supportWriteBlocked(request: NextRequest): boolean {
  if (request.cookies.get("lp_support")?.value !== "1") return false;
  if (!request.cookies.get("blog_session")?.value) return false;
  return (
    !SAFE_METHODS.has(request.method) &&
    !SUPPORT_WRITE_ALLOWLIST.has(request.nextUrl.pathname)
  );
}

/** Cache só para o que é público e igual para todo visitante.
 * A home pode ficar na Cloudflare. Painel, API, login e o que o usuário
 * enviou (/uploads) nunca ficam em cache público. */
export function cacheControlFor(pathname: string): string {
  const noStore = "private, no-store, no-cache, must-revalidate";
  if (pathname.startsWith("/api/") || pathname.startsWith("/painel")) {
    return noStore;
  }
  if (isPublicMarketingPath(pathname)) {
    return PUBLIC_PAGE_CACHE;
  }
  if (pathname.startsWith("/uploads/")) {
    return "private, max-age=300";
  }
  // Em desenvolvimento o chunk não tem hash no nome: com `immutable`, o
  // navegador seguia com a tela antiga depois de mudar o código.
  if (
    process.env.NODE_ENV === "development" &&
    pathname.startsWith("/_next/static/")
  ) {
    return noStore;
  }
  if (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/fonts/") ||
    /\.(woff2|woff|ttf|otf|eot)$/.test(pathname)
  ) {
    return "public, max-age=31536000, immutable";
  }
  // Feature-046.7: `/images` não tem hash no nome (selos, logos de
  // parceiros); com `immutable` de 1 ano, um arquivo trocado ficava velho no
  // navegador por um ano. Um dia de cache, servindo o antigo enquanto revalida.
  if (pathname.startsWith("/images/")) {
    return "public, max-age=86400, stale-while-revalidate=604800";
  }
  if (/\.(jpg|jpeg|png|gif|webp|avif|svg|ico)$/.test(pathname)) {
    return "public, max-age=31536000, stale-while-revalidate=63072000";
  }
  return noStore;
}

export function middleware(request: NextRequest) {
  if (supportWriteBlocked(request)) {
    return NextResponse.json(
      { error: "Modo suporte: somente leitura." },
      { status: 403 },
    );
  }
  // A5.6: repassa à rota o método e o caminho (somente leitura no servidor).
  // Sempre sobrescreve: um cabeçalho vindo do cliente nunca vale.
  const forwarded = new Headers(request.headers);
  forwarded.delete(MUTATION_HEADER);
  forwarded.delete(PATH_HEADER);
  if (!SAFE_METHODS.has(request.method)) {
    forwarded.set(MUTATION_HEADER, "1");
    forwarded.set(PATH_HEADER, request.nextUrl.pathname);
  }
  const response = NextResponse.next({ request: { headers: forwarded } });

  // Headers de segurança
  response.headers.set("X-DNS-Prefetch-Control", "on");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(self)",
  );

  const { pathname } = request.nextUrl;
  const cache = cacheControlFor(pathname);
  response.headers.set("Cache-Control", cache);
  if (cache.includes("no-store")) response.headers.set("Pragma", "no-cache");

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api/auth (auth endpoints)
     * - _next/image (image optimization files)
     * - _next/static (static files - já tem cache)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/image|favicon.ico).*)",
  ],
};
