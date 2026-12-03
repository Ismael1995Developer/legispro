import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * GET /api/painel/publicacoes/audiencias — audiências a confirmar: exige ver
 * audiências E processos; escritório e escopo vêm do servidor; só lê.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const accessMock = vi.hoisted(() => ({ dashboardAccessFor: vi.fn() }));
vi.mock("@/lib/dashboard/access", () => accessMock);

const candidatesMock = vi.hoisted(() => ({ listHearingCandidates: vi.fn() }));
vi.mock("@/lib/publicacoes/hearing-candidates", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/lib/publicacoes/hearing-candidates")
  >()),
  ...candidatesMock,
}));

const { GET } = await import("./route");
const { AuthError } = await import("@/lib/auth");

function ctx(scope: string) {
  return {
    user: { id: 7, role: "LAWYER" },
    scope,
    tenant: { tenantId: "t1" },
    scopeCtx: { userId: 7, departmentPeerIds: [7] },
  };
}

const get = (qs = "") =>
  GET(
    new NextRequest(`http://localhost/api/painel/publicacoes/audiencias${qs}`),
  );

describe("GET /api/painel/publicacoes/audiencias", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    accessMock.dashboardAccessFor.mockResolvedValue({ clients: null });
    candidatesMock.listHearingCandidates.mockResolvedValue({
      items: [],
      total: 0,
    });
  });

  it("exige ver audiências e ver processos", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("ALL"));
    await get();
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "hearings",
      "VIEW",
    );
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "processes",
      "VIEW",
    );
  });

  it("sem permissão: recusa e não consulta", async () => {
    tenantMock.requireTenantPermission.mockRejectedValueOnce(
      new AuthError("Sem permissão", 403),
    );
    const res = await get();
    expect(res.status).toBe(403);
    expect(candidatesMock.listHearingCandidates).not.toHaveBeenCalled();
  });

  it("escritório inteiro: sem filtro; escopo próprio: recorta pelo processo", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("ALL"));
    await get("?processId=12");
    expect(candidatesMock.listHearingCandidates).toHaveBeenLastCalledWith(
      "t1",
      { scopeWhere: undefined, clientGrant: null, processId: 12, limit: 50 },
    );

    tenantMock.requireTenantPermission.mockResolvedValue(ctx("SELF"));
    await get();
    const [, options] = candidatesMock.listHearingCandidates.mock.lastCall!;
    expect(options.scopeWhere).toEqual({
      AND: [
        { process: { responsibleLawyerId: 7 } },
        { process: { responsibleLawyerId: 7 } },
      ],
    });
  });

  it("o nome do cliente só segue com clients:VIEW (grant repassado à consulta)", async () => {
    const grant = { scope: "ALL", ctx: { userId: 7, departmentPeerIds: [] } };
    accessMock.dashboardAccessFor.mockResolvedValue({ clients: grant });
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("ALL"));
    await get();
    const [, options] = candidatesMock.listHearingCandidates.mock.lastCall!;
    expect(options.clientGrant).toEqual(grant);
  });

  it("filtro inválido: 400", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("ALL"));
    const res = await get("?processId=abc");
    expect(res.status).toBe(400);
    expect(candidatesMock.listHearingCandidates).not.toHaveBeenCalled();
  });
});
