import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rodada RBAC AÇÃO+ESCOPO — GET/PATCH/DELETE de um evento de agenda agora
 * checam `isOwnerInScope` contra `AgendaEvent.responsibleId`.
 *
 * Fase 1.2D (MT-3) — migrado para `requireTenantPermission`; a busca do
 * evento agora é `findFirst({ id, tenantId })`, nunca `findUnique({ id })`. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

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

const prismaMock = vi.hoisted(() => ({
  agendaEvent: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const repoMock = vi.hoisted(() => ({
  updateAgendaEvent: vi.fn(),
  deleteAgendaEvent: vi.fn(),
}));
vi.mock("@/lib/agenda/agenda-event-repository", () => repoMock);

const { GET, PATCH, DELETE } = await import("./route");

const params = { params: Promise.resolve({ id: "8" }) };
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

describe("GET/PATCH/DELETE /api/painel/agenda/eventos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("GET: escopo ASSIGNED, 403 quando o evento é de outro responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.agendaEvent.findFirst.mockResolvedValue({ responsibleId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("PATCH: escopo ASSIGNED, 403 quando o evento é de outro responsável — nunca atualiza", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.agendaEvent.findFirst.mockResolvedValue({ responsibleId: 55 });
    const res = await PATCH(
      new NextRequest("http://localhost/x", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "x" }),
      }),
      params,
    );
    expect(res.status).toBe(403);
    expect(repoMock.updateAgendaEvent).not.toHaveBeenCalled();
  });

  it("DELETE: escopo DEPARTMENT, passa quando o responsável está no mesmo departamento", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "DEPARTMENT"));
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([1, 55]);
    prismaMock.agendaEvent.findFirst.mockResolvedValue({ responsibleId: 55 });
    repoMock.deleteAgendaEvent.mockResolvedValue(true);
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
    expect(prismaMock.agendaEvent.findFirst.mock.calls[0][0]).toMatchObject({
      where: { id: 8, tenantId: "t1" },
    });
  });
});
