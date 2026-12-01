import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — antes, mover QUALQUER card do Kanban só exigia
 * `agenda:EDIT` (bypass: usuário sem `appointments:EDIT` movia agendamento
 * só por ter `agenda:EDIT`). Agora cada `kind` exige a permissão do recurso
 * real (deadlines/hearings/appointments/agenda) + escopo sobre o dono real.
 *
 * Fase 1.2D (MT-3) — migrado para `requireTenantPermission`; a checagem de
 * responsável (`fetchResponsibleId`) usa `findFirst({ id, ...tenant })`, e o
 * `moveKanbanItem` real (não mockado) usa `updateMany({ where: { id,
 * ...tenant } })` — antes fazia `update({ where: { id } })` cru, sem checar
 * tenant nem existência.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

class FakeAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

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
  deadline: { findFirst: vi.fn(), updateMany: vi.fn() },
  hearing: { findFirst: vi.fn(), updateMany: vi.fn() },
  booking: { findFirst: vi.fn(), updateMany: vi.fn() },
  agendaEvent: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

vi.mock("@/lib/agenda/agenda-event-repository", () => ({
  updateAgendaEventStatus: vi.fn(),
}));

const { PATCH } = await import("./route");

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

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/painel/agenda/kanban — permissão do recurso real por tipo de card", () => {
  beforeEach(() => vi.clearAllMocks());

  it("card 'agendamento': exige appointments:EDIT, não agenda:EDIT", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.booking.findFirst.mockResolvedValue({ lawyerId: 1 });
    prismaMock.booking.updateMany.mockResolvedValue({ count: 1 });
    await PATCH(
      makeRequest({ kind: "agendamento", id: 1, status: "CONCLUIDO" }),
    );
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "appointments",
      "EDIT",
    );
  });

  it("card 'prazo': exige deadlines:EDIT", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.deadline.findFirst.mockResolvedValue({ responsibleId: 1 });
    prismaMock.deadline.updateMany.mockResolvedValue({ count: 1 });
    await PATCH(makeRequest({ kind: "prazo", id: 1, status: "CONCLUIDO" }));
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "deadlines",
      "EDIT",
    );
  });

  it("escopo ASSIGNED: 403 quando o agendamento é de outro advogado — nunca move o card", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.booking.findFirst.mockResolvedValue({ lawyerId: 55 });
    const res = await PATCH(
      makeRequest({ kind: "agendamento", id: 1, status: "CONCLUIDO" }),
    );
    expect(res.status).toBe(403);
    expect(prismaMock.booking.updateMany).not.toHaveBeenCalled();
  });

  it("403 quando falta a permissão do recurso real, mesmo tendo agenda:EDIT implícito", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para appointments:edit",
        403,
      ),
    );
    const res = await PATCH(
      makeRequest({ kind: "agendamento", id: 1, status: "CONCLUIDO" }),
    );
    expect(res.status).toBe(403);
    expect(prismaMock.booking.updateMany).not.toHaveBeenCalled();
  });

  it("404 quando o item não existe", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.deadline.findFirst.mockResolvedValue(null);
    const res = await PATCH(
      makeRequest({ kind: "prazo", id: 999, status: "CONCLUIDO" }),
    );
    expect(res.status).toBe(404);
  });

  it("busca de responsável sempre filtrada por tenant (anti-IDOR)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.booking.findFirst.mockResolvedValue({ lawyerId: 1 });
    prismaMock.booking.updateMany.mockResolvedValue({ count: 1 });
    await PATCH(
      makeRequest({ kind: "agendamento", id: 1, status: "CONCLUIDO" }),
    );
    expect(prismaMock.booking.findFirst.mock.calls[0][0]).toMatchObject({
      where: { id: 1, tenantId: "t1" },
    });
    expect(prismaMock.booking.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 1, tenantId: "t1" },
    });
  });
});
