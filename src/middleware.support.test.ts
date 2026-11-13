import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware, supportWriteBlocked } from "./middleware";

const req = (path: string, method: string, support: boolean) =>
  new NextRequest(`http://localhost${path}`, {
    method,
    headers: support ? { cookie: "lp_support=1" } : {},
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
});
