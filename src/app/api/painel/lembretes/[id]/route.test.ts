import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — resolver/adiar um lembrete de OUTRO usuário
 * (fora do escopo configurado) agora é bloqueado antes de tocar o registro.
 *
 * Fase 1.2D (MT-3) — migrado para `requireTenantPermission`; a busca do
 * lembrete agora é `findFirst({ id, tenantId })`, nunca `findUnique({ id })`.
 */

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
  entityReminder: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const repoMock = vi.hoisted(() => ({
  resolveReminder: vi.fn(),
  snoozeReminder: vi.fn(),
}));
vi.mock("@/lib/reminders/repository", () => repoMock);

const { PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "3" }) };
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

describe("PATCH /api/painel/lembretes/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o lembrete não existe", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.entityReminder.findFirst.mockResolvedValue(null);
    const res = await PATCH(makeRequest({ action: "resolve" }), params);
    expect(res.status).toBe(404);
  });

  it("escopo ASSIGNED: 403 quando o lembrete é de outro usuário — nunca resolve", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.entityReminder.findFirst.mockResolvedValue({
      assignedUserId: 55,
    });
    const res = await PATCH(makeRequest({ action: "resolve" }), params);
    expect(res.status).toBe(403);
    expect(repoMock.resolveReminder).not.toHaveBeenCalled();
  });

  it("escopo ASSIGNED: resolve quando o lembrete é do próprio usuário", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.entityReminder.findFirst.mockResolvedValue({
      assignedUserId: 1,
    });
    repoMock.resolveReminder.mockResolvedValue({ id: 3, status: "RESOLVED" });
    const res = await PATCH(makeRequest({ action: "resolve" }), params);
    expect(res.status).toBe(200);
    expect(repoMock.resolveReminder).toHaveBeenCalledTimes(1);
    expect(repoMock.resolveReminder).toHaveBeenCalledWith(3, "t1", 1);
  });

  it("lembrete sem responsável (assignedUserId null): escopo não-ALL nega por padrão", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.entityReminder.findFirst.mockResolvedValue({
      assignedUserId: null,
    });
    const res = await PATCH(makeRequest({ action: "resolve" }), params);
    expect(res.status).toBe(403);
  });
});
