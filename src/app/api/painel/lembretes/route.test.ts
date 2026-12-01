import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `lembretes` usava `requireStaff()`. Prova que
 * agora exige `reminders:VIEW`/`reminders:CREATE` de verdade. Rodada RBAC
 * AÇÃO+ESCOPO: prova também que a listagem geral (sem `mode`) substitui
 * `assignedUserId` pelo valor do escopo em vez de confiar no que o cliente
 * pediu — antes, qualquer um com `reminders:VIEW` podia passar
 * `?assignedUserId=<outro>` e ver a lista de qualquer usuário mesmo com
 * escopo ASSIGNED/DEPARTMENT configurado no cargo.
 *
 * Fase 1.2D (MT-3) — migrado para `requireTenantPermission`; `listReminders`
 * agora recebe `tenantId` como primeiro argumento, `filters` como segundo.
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

const repoMock = vi.hoisted(() => ({
  countReminders: vi.fn(),
  createReminder: vi.fn(),
  getActiveReminders: vi.fn(),
  getOverdueReminders: vi.fn(),
  getRemindersNeedingPopup: vi.fn(),
  getResolvedReminders: vi.fn(),
  listReminders: vi.fn(),
}));
vi.mock("@/lib/reminders/repository", () => repoMock);

const { GET, POST } = await import("./route");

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

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/lembretes");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/lembretes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/lembretes — RBAC (BUG-003)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "reminders",
      "VIEW",
    );
    expect(repoMock.listReminders).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem reminders:VIEW", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para reminders:view",
        403,
      ),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listReminders).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede reminders:VIEW", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listReminders.mockResolvedValue([]);
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listReminders).toHaveBeenCalledTimes(1);
    expect(repoMock.listReminders.mock.calls[0][0]).toBe("t1");
  });

  it("escopo ASSIGNED: ignora assignedUserId pedido pelo cliente e força o do usuário logado", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ASSIGNED"));
    repoMock.listReminders.mockResolvedValue([]);
    const res = await GET(
      new NextRequest(
        "http://localhost/api/painel/lembretes?assignedUserId=999",
      ),
    );
    expect(res.status).toBe(200);
    const filters = repoMock.listReminders.mock.calls[0][1];
    expect(filters.assignedUserId).toBe(7);
    expect(permRepoMock.getDepartmentPeerIds).not.toHaveBeenCalled();
  });

  it("escopo DEPARTMENT: filtra por assignedUserId IN os pares do departamento", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "DEPARTMENT"));
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([7, 8, 9]);
    repoMock.listReminders.mockResolvedValue([]);
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    const filters = repoMock.listReminders.mock.calls[0][1];
    expect(filters.assignedUserId).toEqual([7, 8, 9]);
  });

  it("A5.1A — escopo SUBORDINATES: filtra pela equipe, ignorando o pedido", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(
      ctx(7, "SUBORDINATES"),
    );
    permRepoMock.getSubordinateIds.mockResolvedValue([7, 20]);
    repoMock.listReminders.mockResolvedValue([]);
    await GET(
      new NextRequest(
        "http://localhost/api/painel/lembretes?assignedUserId=999",
      ),
    );
    expect(repoMock.listReminders.mock.calls[0][1].assignedUserId).toEqual([
      7, 20,
    ]);
  });

  it("A5.1A — escopo desconhecido nunca vira 'sem filtro'", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(
      ctx(7, "QUALQUER" as never),
    );
    repoMock.listReminders.mockResolvedValue([]);
    await GET(
      new NextRequest(
        "http://localhost/api/painel/lembretes?assignedUserId=999",
      ),
    );
    expect(repoMock.listReminders.mock.calls[0][1].assignedUserId).toBe(7);
  });

  it("escopo ALL: respeita o assignedUserId pedido pelo cliente (comportamento antigo preservado)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listReminders.mockResolvedValue([]);
    const res = await GET(
      new NextRequest(
        "http://localhost/api/painel/lembretes?assignedUserId=42",
      ),
    );
    expect(res.status).toBe(200);
    const filters = repoMock.listReminders.mock.calls[0][1];
    expect(filters.assignedUserId).toBe(42);
  });

  it("POST 403 quando falta reminders:CREATE — não chega a criar", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para reminders:create",
        403,
      ),
    );
    const res = await POST(makePostRequest({ title: "x" }));
    expect(res.status).toBe(403);
    expect(repoMock.createReminder).not.toHaveBeenCalled();
  });
});
