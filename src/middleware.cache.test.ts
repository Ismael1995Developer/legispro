import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { cacheControlFor, middleware } from "./middleware";
import { PUBLIC_PAGE_CACHE } from "@/lib/landing/public-cache";

describe("cacheControlFor (Feature-031.6)", () => {
  it("assets estáticos do build e fontes: 1 ano, imutável", () => {
    expect(cacheControlFor("/_next/static/chunks/a.js")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(cacheControlFor("/fonts/Lato.woff2")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  it("imagens do próprio produto continuam em cache público", () => {
    expect(cacheControlFor("/brand/logo.png")).toContain("public");
  });

  it("/images (sem hash no nome) tem 1 dia de cache, não `immutable` de 1 ano (Feature-046.7)", () => {
    const value = cacheControlFor("/images/Selo-da-OAB.webp");
    expect(value).toBe("public, max-age=86400, stale-while-revalidate=604800");
    expect(value).not.toContain("immutable");
  });

  it("fotos enviadas pelo usuário (/uploads) NUNCA ficam em cache público", () => {
    // `.png` casava a regra de imagem e saía `public` por 1 ano.
    for (const path of ["/uploads/avatar-123.png", "/uploads/a/b.jpg"]) {
      const value = cacheControlFor(path);
      expect(value).toContain("private");
      expect(value).not.toContain("public");
    }
  });

  it("páginas e rotas dinâmicas (/login, /health, /painel, /api) não são cacheadas", () => {
    for (const path of [
      "/login",
      "/health",
      "/painel",
      "/painel/login",
      "/api/health",
      "/api/landing/oferta",
    ]) {
      expect(cacheControlFor(path)).toContain("no-store");
    }
  });

  it("a home pública pode ser guardada na Cloudflare", () => {
    expect(cacheControlFor("/")).toBe(PUBLIC_PAGE_CACHE);
    expect(cacheControlFor("/para-advogados-autonomos")).toBe(
      PUBLIC_PAGE_CACHE,
    );
    expect(cacheControlFor("/funcionalidades/outra")).toContain("no-store");
    expect(PUBLIC_PAGE_CACHE).toBe(
      "public, s-maxage=300, stale-while-revalidate=600",
    );
  });
});

describe("middleware — cabeçalhos", () => {
  it("não envia o X-XSS-Protection obsoleto e aplica o cache da rota", () => {
    const res = middleware(new NextRequest("http://localhost/login"));
    expect(res.headers.get("x-xss-protection")).toBeNull();
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("pragma")).toBe("no-cache");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("a home sai com cache público e o painel continua no-store", () => {
    const home = middleware(new NextRequest("http://localhost/"));
    const painel = middleware(new NextRequest("http://localhost/painel"));
    const login = middleware(new NextRequest("http://localhost/painel/login"));
    expect(home.headers.get("cache-control")).toBe(PUBLIC_PAGE_CACHE);
    expect(home.headers.get("pragma")).toBeNull();
    expect(painel.headers.get("cache-control")).toContain("no-store");
    expect(login.headers.get("cache-control")).toContain("no-store");
    expect(painel.headers.get("pragma")).toBe("no-cache");
  });
});
