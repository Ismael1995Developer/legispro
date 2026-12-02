import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Etapa 3B (A4) — rotas de "Processos identificados": permissão (VIEW para
 * listar, EDIT para decidir), escritório e escopo resolvidos no servidor,
 * modo suporte só lê e falha no vínculo desfaz a marcação.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const authMock = vi.hoisted(() => ({ getSupportContext: vi.fn() }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  getSupportContext: authMock.getSupportContext,
}));

const prismaMock = vi.hoisted(() => ({
  prisma: { process: { findFirst: vi.fn() } },
}));
vi.mock("@/lib/prisma", () => prismaMock);

const discoveryMock = vi.hoisted(() => ({
  discoverForTenant: vi.fn(),
  listDiscoveries: vi.fn(),
  ignoreDiscovery: vi.fn(),
  restoreDiscovery: vi.fn(),
  claimDiscoveryForProcess: vi.fn(),
  releaseDiscoveryClaim: vi.fn(),
  // A5.1B: sugestão distribuída ao próprio usuário (7): visível em SELF,
  // para os testes de vínculo seguirem medindo o escopo do PROCESSO.
  getDiscoveryScopeRecord: vi.fn(),
}));
const VISIBLE_TO_USER_7 = {
  processId: null,
  process: null,
  routing: "OAB",
  departmentId: null,
  responsibleUserId: 7,
};

vi.mock("@/lib/processos/discovery", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/processos/discovery")>();
  return { ...original, ...discoveryMock };
});

const lookupMock = vi.hoisted(() => ({ linkReceivedCommunications: vi.fn() }));
vi.mock("@/lib/processos/cnj-lookup", () => lookupMock);

const { GET } = await import("./route");
const { PATCH } = await import("./[id]/route");
const { DiscoveryError } = await import("@/lib/processos/discovery");

function ctx(scope = "ALL") {
  return {
    user: { id: 7, role: "LAWYER" },
    scope,
    tenant: { tenantId: "t1" },
    scopeCtx: { userId: 7, departmentPeerIds: [] },
  };
}

const get = (qs = "") =>
  GET(
    new NextRequest(`http://localhost/api/painel/processos-identificados${qs}`),
  );
const patch = (id: string, body: unknown) =>
  PATCH(
    new NextRequest(
      `http://localhost/api/painel/processos-identificados/${id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    ),
    { params: Promise.resolve({ id }) },
  );

describe("GET /api/painel/processos-identificados", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    discoveryMock.listDiscoveries.mockResolvedValue({ items: [] });
    discoveryMock.getDiscoveryScopeRecord.mockResolvedValue(VISIBLE_TO_USER_7);
  });

  it("exige processes:VIEW e usa o escritório da sessão", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx());
    const res = await get("?status=IGNORADO&tenantId=outro");
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "processes",
      "VIEW",
    );
    expect(discoveryMock.discoverForTenant).toHaveBeenCalledWith("t1");
    // A5.1B: + cliente do banco e escopo (ALL = sem filtro).
    expect(discoveryMock.listDiscoveries).toHaveBeenCalledWith(
      "t1",
      { status: "IGNORADO" },
      expect.anything(),
      undefined,
    );
  });

  it("sem permissão não varre nem lista", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      Object.assign(new Error("Acesso negado"), { status: 403 }),
    );
    expect((await get()).status).toBe(403);
    expect(discoveryMock.discoverForTenant).not.toHaveBeenCalled();
    expect(discoveryMock.listDiscoveries).not.toHaveBeenCalled();
  });

  it("modo suporte só lista, sem escrever", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx());
    authMock.getSupportContext.mockResolvedValue({ adminId: 1 });
    expect((await get()).status).toBe(200);
    expect(discoveryMock.discoverForTenant).not.toHaveBeenCalled();
  });

  it("status desconhecido → 400", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx());
    expect((await get("?status=TUDO")).status).toBe(400);
  });
});

describe("PATCH /api/painel/processos-identificados/[id]", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    discoveryMock.getDiscoveryScopeRecord.mockResolvedValue(VISIBLE_TO_USER_7);
  });

  it("exige processes:EDIT", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      Object.assign(new Error("Acesso negado"), { status: 403 }),
    );
    expect((await patch("5", { action: "ignore" })).status).toBe(403);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "processes",
      "EDIT",
    );
    expect(discoveryMock.ignoreDiscovery).not.toHaveBeenCalled();
  });

  it("ignorar e restaurar no escritório da sessão", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx());
    await patch("5", { action: "ignore" });
    await patch("5", { action: "restore" });
    expect(discoveryMock.ignoreDiscovery).toHaveBeenCalledWith(5, "t1", 7);
    expect(discoveryMock.restoreDiscovery).toHaveBeenCalledWith(5, "t1", 7);
  });

  it("ação inválida → 400; decisão repetida → 409", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx());
    expect((await patch("5", { action: "cadastrar" })).status).toBe(400);
    discoveryMock.ignoreDiscovery.mockRejectedValue(
      new DiscoveryError("Esta sugestão já foi decidida.", 409),
    );
    expect((await patch("5", { action: "ignore" })).status).toBe(409);
  });

  it("vincular a processo fora do escopo → 404, sem marcar", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("SELF"));
    prismaMock.prisma.process.findFirst.mockResolvedValue(null);
    const res = await patch("5", { action: "link", processId: 9 });
    expect(res.status).toBe(404);
    expect(prismaMock.prisma.process.findFirst).toHaveBeenCalledWith({
      where: { AND: [{ id: 9, tenantId: "t1" }, { responsibleLawyerId: 7 }] },
      select: { id: true },
    });
    expect(discoveryMock.claimDiscoveryForProcess).not.toHaveBeenCalled();
  });

  it("vincular liga as comunicações; se falhar, desfaz a marcação", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx());
    prismaMock.prisma.process.findFirst.mockResolvedValue({ id: 9 });
    discoveryMock.claimDiscoveryForProcess.mockResolvedValue({
      processNumber: "10001233820255040011",
    });
    lookupMock.linkReceivedCommunications.mockResolvedValue(2);
    const ok = await patch("5", { action: "link", processId: 9 });
    expect(await ok.json()).toMatchObject({ linkedCommunications: 2 });
    expect(lookupMock.linkReceivedCommunications).toHaveBeenCalledWith(
      "t1",
      9,
      "10001233820255040011",
      7,
    );

    lookupMock.linkReceivedCommunications.mockRejectedValue(new Error("x"));
    const fail = await patch("5", { action: "link", processId: 9 });
    expect(fail.status).toBe(500);
    expect(discoveryMock.releaseDiscoveryClaim).toHaveBeenCalledWith(5, "t1");
  });
});
