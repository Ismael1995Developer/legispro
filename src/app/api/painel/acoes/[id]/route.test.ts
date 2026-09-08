import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rodada RBAC AÇÃO+ESCOPO — GET/PATCH de uma ação agora checam
 * `isOwnerInScope` contra `LegalAction.responsibleId`. */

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
    requirePermission: vi.fn(),
    AuthError: FakeAuthError,
  };
});
vi.mock("@/lib/auth", () => authMock);

const permRepoMock = vi.hoisted(() => ({ getDepartmentPeerIds: vi.fn() }));
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const repoMock = vi.hoisted(() => ({
  getLegalAction: vi.fn(),
  updateLegalAction: vi.fn(),
  deleteLegalAction: vi.fn(),
}));
vi.mock("@/lib/acoes/repository", () => repoMock);

const { GET, PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "9" }) };

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/painel/acoes/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando a ação é de outro responsável", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getLegalAction.mockResolvedValue({ responsibleId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ALL: 200 independente do responsável", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.getLegalAction.mockResolvedValue({ responsibleId: 999 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });
});

describe("PATCH /api/painel/acoes/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando a ação é de outro responsável — nunca chama update", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getLegalAction.mockResolvedValue({ responsibleId: 55 });
    const res = await PATCH(makePatchRequest({ priority: "alta" }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateLegalAction).not.toHaveBeenCalled();
  });

  it("escopo ASSIGNED: passa quando a ação é do próprio responsável", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getLegalAction.mockResolvedValue({ responsibleId: 1 });
    repoMock.updateLegalAction.mockResolvedValue({ id: 9 });
    const res = await PATCH(makePatchRequest({ priority: "alta" }), params);
    expect(res.status).toBe(200);
  });
});
