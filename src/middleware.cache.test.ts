import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { cacheControlFor, middleware } from "./middleware";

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
    for (const path of ["/login", "/health", "/painel/login", "/api/health"]) {
      expect(cacheControlFor(path)).toContain("no-store");
    }
    expect(cacheControlFor("/")).toContain("no-store");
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
});
