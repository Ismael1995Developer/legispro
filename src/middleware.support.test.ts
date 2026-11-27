import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware, supportWriteBlocked } from "./middleware";

/** `support` = sessão de suporte: marca + cookie de sessão. O middleware não
 * abre o JWT; sem `blog_session` a marca é órfã e não trava escrita. */
const req = (path: string, method: string, support: boolean) =>
  new NextRequest(`http://localhost${path}`, {
    method,
    headers: support
      ? { cookie: "lp_support=1; blog_session=sessao-suporte" }
      : {},
  });

describe("modo suporte somente leitura (middleware)", () => {
  it("recusa escrita em /api com a marca de suporte", async () => {
    expect(supportWriteBlocked(req("/api/processos", "POST", true))).toBe(true);
    expect(supportWriteBlocked(req("/api/processos/1", "DELETE", true))).toBe(
      true,
    );
    expect(supportWriteBlocked(req("/painel/processos", "POST", true))).toBe(
      true,
    );
    const res = middleware(req("/api/processos", "PATCH", true));
    expect(res.status).toBe(403);
  });

  it("deixa ler, sair e quem não está em suporte", () => {
    expect(supportWriteBlocked(req("/api/processos", "GET", true))).toBe(false);
    expect(supportWriteBlocked(req("/api/auth/logout", "POST", true))).toBe(
      false,
    );
    expect(supportWriteBlocked(req("/api/processos", "POST", false))).toBe(
      false,
    );
    expect(supportWriteBlocked(req("/painel/processos", "GET", true))).toBe(
      false,
    );
  });

  it("com lp_support e sem sessão, POST /api/auth/login não recebe 403", () => {
    const request = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { cookie: "lp_support=1" },
    });
    expect(supportWriteBlocked(request)).toBe(false);
    expect(middleware(request).status).not.toBe(403);
  });

  it("com sessão de suporte, POST de escrita continua 403", () => {
    const res = middleware(req("/api/processos", "POST", true));
    expect(res.status).toBe(403);
    expect(supportWriteBlocked(req("/api/clientes", "PUT", true))).toBe(true);
  });

  it("login, desbloqueio e recuperação de senha passam mesmo com a sessão de suporte", () => {
    for (const path of [
      "/api/auth/login",
      "/api/auth/password-reset/request",
      "/api/auth/password-reset/confirm",
    ]) {
      const res = middleware(req(path, "POST", true));
      expect(res.status).not.toBe(403);
    }
    expect(
      supportWriteBlocked(req("/api/auth/switch-tenant", "POST", true)),
    ).toBe(true);
  });
});
