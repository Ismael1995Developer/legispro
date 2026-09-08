import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — GET/PATCH/DELETE de um acordo agora checam
 * `isOwnerInScope` contra `Agreement.responsibleId` (área financeira: não
 * altera nenhuma regra de cálculo/pagamento, só quem pode ver/mexer em qual
 * acordo).
 */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return { requirePermission: vi.fn(), AuthError: FakeAuthError };
});
vi.mock("@/lib/auth", () => authMock);

const permRepoMock = vi.hoisted(() => ({ getDepartmentPeerIds: vi.fn() }));
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const repoMock = vi.hoisted(() => ({
  getAgreement: vi.fn(),
  updateAgreement: vi.fn(),
  deleteAgreement: vi.fn(),
}));
vi.mock("@/lib/acordos/repository", () => repoMock);

const { GET, PATCH, DELETE } = await import("./route");

const params = { params: Promise.resolve({ id: "3" }) };

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/painel/acordos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o acordo é de outro responsável", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ALL: 200 independente do responsável", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 999 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });
});

describe("PATCH /api/painel/acordos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o acordo é de outro responsável — nunca atualiza", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    const res = await PATCH(makePatchRequest({ notes: "x" }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateAgreement).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/painel/acordos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o acordo é de outro responsável — nunca exclui", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
    expect(repoMock.deleteAgreement).not.toHaveBeenCalled();
  });

  it("escopo DEPARTMENT: exclui quando o responsável está no mesmo departamento", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "DEPARTMENT",
    });
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([1, 55]);
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    repoMock.deleteAgreement.mockResolvedValue(undefined);
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
    expect(repoMock.deleteAgreement).toHaveBeenCalledTimes(1);
  });
});
