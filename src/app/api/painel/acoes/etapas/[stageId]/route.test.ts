import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const tenantMock = vi.hoisted(() => ({
  resolveTenantContext: vi.fn(),
}));
vi.mock("@/lib/tenant/context", () => tenantMock);

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return {
    requireAdmin: vi.fn(),
    AuthError: FakeAuthError,
  };
});
vi.mock("@/lib/auth", () => authMock);

const repoMock = vi.hoisted(() => ({
  updateLegalActionStage: vi.fn(),
  deleteLegalActionStage: vi.fn(),
}));
vi.mock("@/lib/acoes/repository", () => repoMock);

const { DELETE } = await import("./route");

const params = { params: Promise.resolve({ stageId: "12" }) };

function call(url: string) {
  return DELETE(new NextRequest(url, { method: "DELETE" }), params);
}

beforeEach(() => {
  vi.clearAllMocks();
  authMock.requireAdmin.mockResolvedValue({ id: 7 });
  tenantMock.resolveTenantContext.mockResolvedValue({ tenantId: "t1" });
  repoMock.deleteLegalActionStage.mockResolvedValue({ transferred: 0 });
});

describe("DELETE /api/painel/acoes/etapas/[stageId]", () => {
  it("exclui etapa vazia sem destino", async () => {
    const res = await call("http://localhost/api/painel/acoes/etapas/12");
    expect(res.status).toBe(200);
    expect(repoMock.deleteLegalActionStage).toHaveBeenCalledWith(
      12,
      undefined,
      "t1",
      7,
    );
  });

  it("repassa a etapa de destino quando há ações para transferir", async () => {
    await call("http://localhost/api/painel/acoes/etapas/12?transferTo=4");
    expect(repoMock.deleteLegalActionStage).toHaveBeenCalledWith(
      12,
      4,
      "t1",
      7,
    );
  });

  it("devolve a mensagem quando a etapa tem cadeado", async () => {
    const error = new Error(
      "Esta etapa é usada pelas regras do sistema e não pode ser excluída.",
    );
    Object.assign(error, { status: 409 });
    repoMock.deleteLegalActionStage.mockRejectedValueOnce(error);
    const res = await call("http://localhost/api/painel/acoes/etapas/12");
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: expect.stringMatching(/não pode ser excluída/),
    });
  });
});
