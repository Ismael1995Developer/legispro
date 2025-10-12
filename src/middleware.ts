import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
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
  if (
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
  // API routes - cache curto
  else if (pathname.startsWith("/api/")) {
    response.headers.set(
      "Cache-Control",
      "public, max-age=300, stale-while-revalidate=600",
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
    "/((?!api/auth|_next/image|favicon.ico).*)",
  ],
};
