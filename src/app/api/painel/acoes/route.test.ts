import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `acoes` usava `requireStaff()` (só checava "é da
 * equipe interna", nunca o RBAC granular). Prova que agora exige
 * `actions:VIEW`/`actions:CREATE` de verdade.
 *
 * Fase 1.2D (MT-3) — migrado para `requireTenantPermission`, mesmo padrão de
 * `processos/[id]/route.test.ts`.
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
    // A5.1B: o processo da ação também é conferido; aqui a pessoa vê todos
    // os processos, então vale só o escopo da ação (o que estes testes medem).
    // PR 1B: o escopo vem do vínculo do escritório ativo (`actorScope`).
    actorScope: vi.fn(async () => "ALL"),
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
  listLegalActions: vi.fn(),
  createLegalAction: vi.fn(),
}));
vi.mock("@/lib/acoes/repository", () => repoMock);

// A5.1C: o que a tela mostra (Nova ação, mover) — só apresentação.
const grantsMock = vi.hoisted(() => ({
  actionUiGrants: vi.fn(async () => ({ canCreate: true, canEdit: false })),
}));
vi.mock("@/lib/acoes/ui-grants", () => grantsMock);

const { GET, POST } = await import("./route");

const TENANT = {
  tenantId: "t1",
  tenantSlug: "t1",
  tenantName: "Tenant 1",
  membershipId: "m1",
  membershipRole: "owner",
};

function ctx(userId: number, scope: string) {
  return {
    user: { id: userId, role: "LAWYER", tenantId: "t1" },
    scope,
    tenant: TENANT,
  };
}

function makeGetRequest(query = "") {
  return new NextRequest(`http://localhost/api/painel/acoes${query}`);
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/acoes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/acoes — RBAC (BUG-003)", () => {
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
      "actions",
      "VIEW",
    );
    expect(repoMock.listLegalActions).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem actions:VIEW", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError("Acesso negado: sem permissão para actions:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listLegalActions).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede actions:VIEW", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listLegalActions).toHaveBeenCalledTimes(1);
    expect(repoMock.listLegalActions.mock.calls[0][0]).toBe("t1");
  });

  it("escopo ASSIGNED: passa where.responsibleId = usuário logado para o repositório", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ASSIGNED"));
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    await GET(makeGetRequest());
    const scopeWhere = repoMock.listLegalActions.mock.calls[0][2];
    expect(scopeWhere).toEqual({ responsibleId: 7 });
  });

  it("escopo DEPARTMENT: passa where.responsibleId IN os pares do departamento", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "DEPARTMENT"));
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([7, 8]);
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    await GET(makeGetRequest());
    const scopeWhere = repoMock.listLegalActions.mock.calls[0][2];
    expect(scopeWhere).toEqual({ responsibleId: { in: [7, 8] } });
  });

  it("A5.1C: 'Minhas ações' usa o id da sessão, nunca o parâmetro", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ALL"));
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    await GET(makeGetRequest("?mine=true&responsibleId=99"));
    expect(repoMock.listLegalActions.mock.calls[0][1]).toMatchObject({
      mine: true,
      responsibleId: 7,
    });
  });

  it("A5.1C: sem 'Minhas ações', o responsável do filtro segue (e o escopo continua à parte)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ASSIGNED"));
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    await GET(makeGetRequest("?responsibleId=99&departmentId=4&due=late"));
    const [, filters, scopeWhere] = repoMock.listLegalActions.mock.calls[0];
    expect(filters).toMatchObject({
      responsibleId: 99,
      departmentId: 4,
      due: "late",
    });
    expect(scopeWhere).toEqual({ responsibleId: 7 });
  });

  it("A5.1C: filtro inválido é 400 e não consulta", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ALL"));
    const res = await GET(makeGetRequest("?due=amanha"));
    expect(res.status).toBe(400);
    expect(repoMock.listLegalActions).not.toHaveBeenCalled();
  });

  it("A5.1C: devolve canCreate/canEdit para a tela esconder o que não pode", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ALL"));
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    const body = await (await GET(makeGetRequest())).json();
    expect(body).toMatchObject({ canCreate: true, canEdit: false });
    expect(grantsMock.actionUiGrants).toHaveBeenCalledWith(
      expect.objectContaining({ id: 7, tenantId: "t1" }),
    );
  });

  it("POST 403 quando falta actions:CREATE — não chega a criar", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para actions:create",
        403,
      ),
    );
    const res = await POST(makePostRequest({ title: "x" }));
    expect(res.status).toBe(403);
    expect(repoMock.createLegalAction).not.toHaveBeenCalled();
  });
});
