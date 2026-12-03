import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rotas do Guia Inteligente: o escritório e a pessoa vêm SEMPRE da sessão
 * (`requireTenant`); o corpo nunca os define.
 */

const tenantMock = vi.hoisted(() => ({ requireTenant: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => {
  class LearningError extends Error {
    constructor(
      message: string,
      public status = 400,
    ) {
      super(message);
    }
  }
  return {
    LearningError,
    getLearning: vi.fn(),
    setEnabled: vi.fn(),
    markUnderstood: vi.fn(),
    resetUserLearning: vi.fn(),
  };
});
vi.mock("@/lib/aprendizado/repository", () => repoMock);

const { GET, PATCH } = await import("./route");
const { POST: understood } = await import("./orientacoes/route");
const { POST: reset } = await import("./reiniciar/route");

const SESSION = {
  user: { id: 7 },
  tenant: { tenantId: "t1", tenantSlug: "t1" },
};
const SNAPSHOT = { enabled: true, epoch: 0, understood: [] };

function json(body: unknown, method = "POST") {
  return new NextRequest("http://localhost/x", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("API do aprendizado", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenant.mockResolvedValue(SESSION);
    repoMock.getLearning.mockResolvedValue(SNAPSHOT);
  });

  it("GET: devolve o aprendizado da pessoa da sessão, sem cache", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(repoMock.getLearning).toHaveBeenCalledWith("t1", 7);
    expect(await res.json()).toEqual(SNAPSHOT);
  });

  it("sem sessão: 401 e nada é lido nem gravado", async () => {
    const { AuthError } = await import("@/lib/auth");
    tenantMock.requireTenant.mockRejectedValue(new AuthError("x", 401));
    expect((await GET()).status).toBe(401);
    expect(
      (await understood(json({ key: "acoes.quadro", version: 1 }))).status,
    ).toBe(401);
    expect(repoMock.markUnderstood).not.toHaveBeenCalled();
    expect(repoMock.getLearning).not.toHaveBeenCalled();
  });

  it("PATCH: grava a preferência da pessoa da sessão", async () => {
    const res = await PATCH(json({ enabled: false }, "PATCH"));
    expect(res.status).toBe(200);
    expect(repoMock.setEnabled).toHaveBeenCalledWith("t1", 7, false);
  });

  it("PATCH: recusa corpo inválido ou com campos a mais (tenantId/userId)", async () => {
    for (const body of [
      {},
      { enabled: "sim" },
      { enabled: true, userId: 99 },
      { enabled: true, tenantId: "outro" },
    ]) {
      expect((await PATCH(json(body, "PATCH"))).status).toBe(400);
    }
    expect(repoMock.setEnabled).not.toHaveBeenCalled();
  });

  it("Entendi: grava com o escritório e a pessoa da sessão", async () => {
    const res = await understood(json({ key: "acoes.quadro", version: 1 }));
    expect(res.status).toBe(200);
    expect(repoMock.markUnderstood).toHaveBeenCalledWith(
      "t1",
      7,
      "acoes.quadro",
      1,
    );
  });

  it("Entendi: o corpo nunca escolhe escritório nem pessoa", async () => {
    for (const body of [
      { key: "acoes.quadro", version: 1, userId: 99 },
      { key: "acoes.quadro", version: 1, tenantId: "outro" },
      { key: "ab", version: 1 },
      { key: "acoes.quadro", version: 0 },
      { key: "acoes.quadro", version: "1" },
      { key: "acoes.quadro" },
    ]) {
      expect((await understood(json(body))).status).toBe(400);
    }
    expect(repoMock.markUnderstood).not.toHaveBeenCalled();
  });

  it("Entendi: orientação fora do catálogo vira 400 (erro do repositório)", async () => {
    repoMock.markUnderstood.mockRejectedValueOnce(
      new repoMock.LearningError("Orientação desconhecida.", 400),
    );
    const res = await understood(json({ key: "nao.existe", version: 1 }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Orientação desconhecida.");
  });

  it("Reiniciar: só a pessoa da sessão, e devolve o estado novo", async () => {
    repoMock.getLearning.mockResolvedValue({ ...SNAPSHOT, enabled: true });
    const res = await reset();
    expect(res.status).toBe(200);
    expect(repoMock.resetUserLearning).toHaveBeenCalledWith("t1", 7);
    expect(await res.json()).toEqual({ ...SNAPSHOT, enabled: true });
  });
});
