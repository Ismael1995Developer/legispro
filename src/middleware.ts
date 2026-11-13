import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/** Métodos que não alteram nada. */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
/** Únicas escritas permitidas no modo suporte: sair dele. */
const SUPPORT_WRITE_ALLOWLIST = new Set(["/api/auth/logout"]);

/**
 * Modo suporte do Master da LeadForge (Feature-030): somente leitura. Com o
 * cookie-marca `lp_support`, toda escrita (qualquer caminho) é recusada aqui, antes de
 * qualquer rota — segunda camada além da recusa em `requirePermission`. A marca
 * é obrigatória para a sessão de suporte valer (`getCurrentUser`), então
 * apagá-la encerra a sessão em vez de liberar escrita.
 */
export function supportWriteBlocked(request: NextRequest): boolean {
  return (
    request.cookies.get("lp_support")?.value === "1" &&
    !SAFE_METHODS.has(request.method) &&
    !SUPPORT_WRITE_ALLOWLIST.has(request.nextUrl.pathname)
  );
}

export function middleware(request: NextRequest) {
  if (supportWriteBlocked(request)) {
    return NextResponse.json(
      { error: "Modo suporte: somente leitura." },
      { status: 403 },
    );
  }
  const response = NextResponse.next();

  // Headers de segurança
  response.headers.set("X-DNS-Prefetch-Control", "on");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Referrer-Policy", "origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );

  // Cache headers otimizados por tipo de conteúdo
  const { pathname } = request.nextUrl;

  // Assets estáticos - cache de 1 ano
  if (pathname.startsWith("/api/") || pathname.startsWith("/painel")) {
    response.headers.set(
      "Cache-Control",
      "private, no-store, no-cache, must-revalidate",
    );
    response.headers.set("Pragma", "no-cache");
  } else if (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/fonts/") ||
    pathname.startsWith("/images/") ||
    pathname.match(/\.(woff2|woff|ttf|otf|eot)$/)
  ) {
    response.headers.set(
      "Cache-Control",
      "public, max-age=31536000, immutable",
    );
  }
  // Imagens - cache de 1 ano com revalidação
  else if (pathname.match(/\.(jpg|jpeg|png|gif|webp|avif|svg|ico)$/)) {
    response.headers.set(
      "Cache-Control",
      "public, max-age=31536000, stale-while-revalidate=63072000",
    );
  }
  // Páginas HTML - cache com revalidação
  else if (pathname.endsWith("/") || pathname.match(/\.(html)$/)) {
    response.headers.set(
      "Cache-Control",
      "public, max-age=3600, stale-while-revalidate=7200",
    );
  }
  // Outros recursos - cache moderado
  else {
    response.headers.set(
      "Cache-Control",
      "public, max-age=3600, stale-while-revalidate=7200",
    );
  }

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
