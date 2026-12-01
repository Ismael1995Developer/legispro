import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rodada RBAC AÇÃO+ESCOPO — GET/PATCH de uma ação agora checam
 * `isOwnerInScope` contra `LegalAction.responsibleId`.
 *
 * Fase 1.2E (MT-4) — achado de CI: este arquivo mockava `@/lib/auth`'s
 * `requirePermission`, mas GET/PATCH usam `requireTenantPermission` de
 * `@/lib/tenant/context` desde o MT-3 — o mock nunca era de fato
 * interceptado, e o teste só "passava" localmente porque `.env` apontava
 * pro banco paralelo real (a chamada real a `resolveTenantContext`
 * conseguia resolver algo). No CI (sem banco nenhum) isso quebrava sempre.
 * Corrigido para o mesmo padrão de `processos/[id]/route.test.ts`. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => ({
  ...tenantMock,
  resolveTenantContext: vi.fn(),
}));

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

// A5.1A: `scopeContextFor` monta o contexto com o mesmo `getDepartmentPeerIds`.
const permRepoMock = vi.hoisted(() => {
  const getDepartmentPeerIds = vi.fn();
  return {
    getDepartmentPeerIds,
    getUserDepartmentIds: vi.fn(async () => [] as number[]),
    getSubordinateIds: vi.fn(async (id: number) => [id]),
    scopeContextFor: vi.fn(async (userId: number, scope: string) =>
      scope === "DEPARTMENT"
        ? {
            userId,
            departmentPeerIds: (await getDepartmentPeerIds(userId)) as number[],
            departmentIds: [] as number[],
          }
        : { userId, departmentPeerIds: [] as number[] },
    ),
  };
});
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const repoMock = vi.hoisted(() => ({
  getLegalAction: vi.fn(),
  updateLegalAction: vi.fn(),
  deleteLegalAction: vi.fn(),
}));
vi.mock("@/lib/acoes/repository", () => repoMock);

const { GET, PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "9" }) };
const TENANT = {
  tenantId: "t1",
  tenantSlug: "t1",
  tenantName: "Tenant 1",
  membershipId: "m1",
  membershipRole: "owner",
};

function ctx(userId: number, scope: string) {
  return { user: { id: userId }, scope, tenant: TENANT };
}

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
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getLegalAction.mockResolvedValue({ responsibleId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ALL: 200 independente do responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getLegalAction.mockResolvedValue({ responsibleId: 999 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
    expect(repoMock.getLegalAction).toHaveBeenCalledWith(9, "t1");
  });
});

describe("PATCH /api/painel/acoes/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando a ação é de outro responsável — nunca chama update", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getLegalAction.mockResolvedValue({ responsibleId: 55 });
    const res = await PATCH(makePatchRequest({ priority: "alta" }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateLegalAction).not.toHaveBeenCalled();
  });

  it("escopo ASSIGNED: passa quando a ação é do próprio responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getLegalAction.mockResolvedValue({ responsibleId: 1 });
    repoMock.updateLegalAction.mockResolvedValue({ id: 9 });
    const res = await PATCH(makePatchRequest({ priority: "alta" }), params);
    expect(res.status).toBe(200);
    const call = repoMock.updateLegalAction.mock.calls[0];
    expect(call[0]).toBe(9);
    expect(call[1]).toMatchObject({ priority: "alta" });
    expect(call[2]).toBe("t1");
    expect(call[3]).toBe(1);
  });
});
