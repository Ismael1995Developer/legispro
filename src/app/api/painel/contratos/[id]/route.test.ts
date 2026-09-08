import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rodada RBAC AÇÃO+ESCOPO — GET/PATCH de um contrato agora checam
 * `isOwnerInScope` contra `Contract.responsibleLawyerId`. */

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
  getContract: vi.fn(),
  updateContract: vi.fn(),
}));
vi.mock("@/lib/contracts/repository", () => repoMock);

const { GET, PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "4" }) };

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/painel/contratos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o contrato é de outro advogado responsável", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getContract.mockResolvedValue({ responsibleLawyerId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo DEPARTMENT: passa quando o responsável está no mesmo departamento", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "DEPARTMENT",
    });
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([1, 55]);
    repoMock.getContract.mockResolvedValue({ responsibleLawyerId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });
});

describe("PATCH /api/painel/contratos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o contrato é de outro advogado — nunca atualiza", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getContract.mockResolvedValue({ responsibleLawyerId: 55 });
    const res = await PATCH(makePatchRequest({ notes: "x" }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateContract).not.toHaveBeenCalled();
  });
});
