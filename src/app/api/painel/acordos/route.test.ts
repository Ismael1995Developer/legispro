import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rodada RBAC AÇÃO+ESCOPO — GET de acordos agora aplica escopo via
 * `Agreement.responsibleId` (antes não filtrava nada — deferido na Onda 0). */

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
const { AuthError: FakeAuthError } = authMock;

const permRepoMock = vi.hoisted(() => ({ getDepartmentPeerIds: vi.fn() }));
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const repoMock = vi.hoisted(() => ({
  listAgreements: vi.fn(),
  createAgreement: vi.fn(),
}));
vi.mock("@/lib/acordos/repository", () => repoMock);

const { GET, POST } = await import("./route");

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/acordos");
}

describe("GET /api/painel/acordos — RBAC ação+escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("401 quando não autenticado", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(repoMock.listAgreements).not.toHaveBeenCalled();
  });

  it("escopo ALL: não passa filtro de responsibleId", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.listAgreements.mockResolvedValue({
      agreements: [],
      total: 0,
      totals: {},
    });
    await GET(makeGetRequest());
    const scopeWhere = repoMock.listAgreements.mock.calls[0][1];
    expect(scopeWhere).toBeUndefined();
  });

  it("escopo ASSIGNED: passa responsibleId = usuário logado", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 7 },
      scope: "ASSIGNED",
    });
    repoMock.listAgreements.mockResolvedValue({
      agreements: [],
      total: 0,
      totals: {},
    });
    await GET(makeGetRequest());
    const scopeWhere = repoMock.listAgreements.mock.calls[0][1];
    expect(scopeWhere).toEqual({ responsibleId: 7 });
  });
});

describe("POST /api/painel/acordos — RBAC", () => {
  beforeEach(() => vi.clearAllMocks());

  it("403 quando falta agreements:CREATE", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para agreements:create",
        403,
      ),
    );
    const res = await POST(
      new NextRequest("http://localhost/x", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(403);
    expect(repoMock.createAgreement).not.toHaveBeenCalled();
  });
});
