import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Fase 1.2 — testes de unidade do Tenant Context (resolução de tenant ativo,
 * regra de auto-seleção com 1 membership, exigência de seleção com >1, e
 * `requireTenantPermission` combinando RBAC + tenant + escopo).
 */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return {
    requireAuth: vi.fn(),
    authorizeInTenant: vi.fn(),
    AuthError: FakeAuthError,
  };
});
vi.mock("@/lib/auth", () => authMock);

const tenantMembershipMock = vi.hoisted(() => ({ findMany: vi.fn() }));
const tenantMock = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { tenantMembership: tenantMembershipMock, tenant: tenantMock },
}));

// Claim de suporte da sessão (Feature-030): por padrão, fora do modo suporte.
const supportMock = vi.hoisted(() => ({ readSupportClaim: vi.fn() }));
vi.mock("@/lib/platform/support-session", () => supportMock);

// Quem a entrada de suporte aceita vem da linha `SupportEntry` (Feature-047.5;
// coberto em `auth.support-entry.test.ts` e contra o banco em
// `demo-entry.integration.test.ts`). Aqui: só o Master destes testes (id 7).
vi.mock("@/lib/platform/support-access", () => ({
  supportSessionAllows: vi.fn(async (userId: number) => userId === 7),
}));

// A5.1A: `scopeContextFor` monta o contexto com o mesmo `getDepartmentPeerIds`.
const permRepoMock = vi.hoisted(() => {
  const getDepartmentPeerIds = vi.fn();
  return {
    getDepartmentPeerIds,
    getUserDepartmentIds: vi.fn(async () => [] as number[]),
    getSubordinateIds: vi.fn(async (id: number) => [id]),
    scopeContextFor: vi.fn(
      async (userId: number, scope: string, tenantId: string | null) =>
        scope === "DEPARTMENT"
          ? {
              userId,
              departmentPeerIds: (await getDepartmentPeerIds(
                userId,
                tenantId,
              )) as number[],
              departmentIds: [] as number[],
            }
          : { userId, departmentPeerIds: [] as number[] },
    ),
  };
});
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const cookieStoreMock = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStoreMock),
}));

const {
  resolveTenantContext,
  requireTenant,
  requireTenantPermission,
  setActiveTenantCookie,
  clearActiveTenantCookie,
  isPlatformAdmin,
  TenantSelectionRequiredError,
} = await import("./context");

function membership(tenantId: string, overrides: Record<string, unknown> = {}) {
  return {
    id: `m-${tenantId}`,
    tenantId,
    role: "member",
    tenant: { id: tenantId, slug: tenantId, name: `Tenant ${tenantId}` },
    ...overrides,
  };
}

describe("resolveTenantContext", () => {
  beforeEach(() => vi.clearAllMocks());

  it("0 memberships ativos → AuthError 403", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([]);
    await expect(resolveTenantContext(1)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("1 membership ativo → seleciona automaticamente, sem olhar cookie", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    const tenant = await resolveTenantContext(1);
    expect(tenant.tenantId).toBe("karine");
    // Não consulta a DICA de tenant ativo (o cookie da sessão é outra coisa).
    expect(cookieStoreMock.get).not.toHaveBeenCalledWith("active_tenant_id");
  });

  it(">1 memberships + cookie válido → usa o tenant do cookie", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    cookieStoreMock.get.mockReturnValue({ value: "tenant-b" });
    const tenant = await resolveTenantContext(1);
    expect(tenant.tenantId).toBe("tenant-b");
  });

  it(">1 memberships + cookie apontando para tenant ao qual o usuário NÃO pertence → ignora o cookie, exige seleção (nunca confia cegamente)", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    cookieStoreMock.get.mockReturnValue({ value: "tenant-outro-nao-membro" });
    await expect(resolveTenantContext(1)).rejects.toBeInstanceOf(
      TenantSelectionRequiredError,
    );
  });

  it(">1 memberships + sem cookie → TenantSelectionRequiredError com a lista de opções", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    cookieStoreMock.get.mockReturnValue(undefined);
    try {
      await resolveTenantContext(1);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(TenantSelectionRequiredError);
      const err = error as InstanceType<typeof TenantSelectionRequiredError>;
      expect(err.memberships.map((m) => m.tenantId).sort()).toEqual([
        "karine",
        "tenant-b",
      ]);
    }
  });

  it("só considera membership ACTIVE e tenant ACTIVE — via where da própria query", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    await resolveTenantContext(1);
    const where = tenantMembershipMock.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({
      userId: 1,
      active: true,
      tenant: { status: "ACTIVE" },
    });
  });
});

describe("requireTenant", () => {
  beforeEach(() => vi.clearAllMocks());

  it("combina requireAuth + resolveTenantContext (reaproveita, não duplica)", async () => {
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "karine" });
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    const { user, tenant } = await requireTenant();
    expect(user.id).toBe(9);
    expect(tenant.tenantId).toBe("karine");
  });
});

describe("requireTenantPermission", () => {
  beforeEach(() => vi.clearAllMocks());

  it("combina requirePermission (RBAC) + tenant — nunca troca a ordem por engano", async () => {
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "karine" });
    authMock.authorizeInTenant.mockResolvedValue("ALL");
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    const result = await requireTenantPermission("clients", "VIEW");
    // PR 1B: o escritório é resolvido ANTES, e o RBAC é calculado nele.
    expect(authMock.authorizeInTenant).toHaveBeenCalledWith(
      { id: 9, tenantId: "karine" },
      "clients",
      "VIEW",
    );
    expect(result.tenant.tenantId).toBe("karine");
    expect(result.scope).toBe("ALL");
  });

  it("scope ALL/ASSIGNED/SELF: nunca busca departmentPeerIds (evita query desnecessária)", async () => {
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "karine" });
    authMock.authorizeInTenant.mockResolvedValue("ASSIGNED");
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    const result = await requireTenantPermission("clients", "VIEW");
    expect(permRepoMock.getDepartmentPeerIds).not.toHaveBeenCalled();
    expect(result.scopeCtx).toEqual({ userId: 9, departmentPeerIds: [] });
  });

  it("scope DEPARTMENT: resolve departmentPeerIds", async () => {
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "karine" });
    authMock.authorizeInTenant.mockResolvedValue("DEPARTMENT");
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([9, 10]);
    const result = await requireTenantPermission("clients", "VIEW");
    expect(permRepoMock.getDepartmentPeerIds).toHaveBeenCalledWith(9, "karine");
    expect(result.scopeCtx.departmentPeerIds).toEqual([9, 10]);
  });

  it("se o usuário não tem tenant ativo, RBAC nem chega a resolver escopo com sucesso — a requisição falha", async () => {
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "karine" });
    authMock.authorizeInTenant.mockResolvedValue("ALL");
    tenantMembershipMock.findMany.mockResolvedValue([]);
    await expect(
      requireTenantPermission("clients", "VIEW"),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("setActiveTenantCookie / clearActiveTenantCookie", () => {
  beforeEach(() => vi.clearAllMocks());

  it("grava o cookie httpOnly com o tenantId informado", async () => {
    await setActiveTenantCookie("karine");
    expect(cookieStoreMock.set).toHaveBeenCalledWith(
      "active_tenant_id",
      "karine",
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it("remove o cookie no logout/limpeza", async () => {
    await clearActiveTenantCookie();
    expect(cookieStoreMock.delete).toHaveBeenCalledWith("active_tenant_id");
  });
});

describe("isPlatformAdmin (Fase 1.2D/1.2T — allowlist mínima, nunca bypass de role)", () => {
  const ORIGINAL_ENV = process.env.PLATFORM_ADMIN_USER_IDS;
  afterEach(() => {
    process.env.PLATFORM_ADMIN_USER_IDS = ORIGINAL_ENV;
  });

  it("sem env var configurada, ninguém é platform admin", () => {
    delete process.env.PLATFORM_ADMIN_USER_IDS;
    expect(isPlatformAdmin(1)).toBe(false);
  });

  it("usuário fora da allowlist não é platform admin", () => {
    process.env.PLATFORM_ADMIN_USER_IDS = "5,10";
    expect(isPlatformAdmin(1)).toBe(false);
  });

  it("usuário na allowlist é platform admin", () => {
    process.env.PLATFORM_ADMIN_USER_IDS = "5,10";
    expect(isPlatformAdmin(10)).toBe(true);
  });
});

describe("requireTenantPermission — módulos do plano (Feature-024)", () => {
  beforeEach(() => vi.clearAllMocks());

  function asUserWithPlan(entitlements: unknown) {
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "t1" });
    authMock.authorizeInTenant.mockResolvedValue("ALL");
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("t1", {
        tenant: {
          id: "t1",
          slug: "t1",
          name: "Tenant t1",
          entitlements,
        },
      }),
    ]);
  }

  it("módulo fora do plano → 403, mesmo com a permissão RBAC concedida", async () => {
    asUserWithPlan({ modules: ["essencial"] });
    await expect(
      requireTenantPermission("finance", "VIEW"),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("módulo no plano passa; o essencial sempre passa", async () => {
    asUserWithPlan({ modules: ["honorarios"] });
    await expect(
      requireTenantPermission("finance", "VIEW"),
    ).resolves.toBeDefined();
    await expect(
      requireTenantPermission("clients", "VIEW"),
    ).resolves.toBeDefined();
  });

  it("tenant sem plano registrado (null) mantém todos os módulos", async () => {
    asUserWithPlan(null);
    await expect(
      requireTenantPermission("processes", "VIEW"),
    ).resolves.toBeDefined();
  });
});

describe("resolveTenantContext — modo suporte do Master (Feature-030)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("PLATFORM_ADMIN_USER_IDS", "7");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("Master da plataforma entra no escritório do claim, sem vínculo", async () => {
    supportMock.readSupportClaim.mockResolvedValue({
      tenantId: "cliente-x",
      entryId: "entry-1",
    });
    tenantMock.findFirst.mockResolvedValue({
      id: "cliente-x",
      slug: "cliente-x",
      name: "Cliente X",
      entitlements: null,
    });
    const tenant = await resolveTenantContext(7);
    expect(tenant).toMatchObject({
      tenantId: "cliente-x",
      membershipRole: "support",
      membershipId: "support:entry-1",
    });
    expect(tenantMembershipMock.findMany).not.toHaveBeenCalled();
  });

  it("claim de suporte em conta fora da allowlist é recusado", async () => {
    supportMock.readSupportClaim.mockResolvedValue({
      tenantId: "cliente-x",
      entryId: "entry-1",
    });
    await expect(resolveTenantContext(8)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("escritório inativo ou inexistente é recusado", async () => {
    supportMock.readSupportClaim.mockResolvedValue({
      tenantId: "sumiu",
      entryId: "entry-2",
    });
    tenantMock.findFirst.mockResolvedValue(null);
    await expect(resolveTenantContext(7)).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("PR 1B — escritório do usuário × escritório resolvido", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supportMock.readSupportClaim.mockResolvedValue(null);
  });

  it("se a resolução chega a outro escritório, nada é autorizado (409)", async () => {
    // `getCurrentUser` escolheu "a"; o vínculo mudou e agora só existe "b".
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "a" });
    tenantMembershipMock.findMany.mockResolvedValue([membership("b")]);
    await expect(
      requireTenantPermission("clients", "VIEW"),
    ).rejects.toMatchObject({ status: 409 });
    expect(authMock.authorizeInTenant).not.toHaveBeenCalled();
  });

  it("sem escritório no usuário e um vínculo surgindo no meio: também recusa", async () => {
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: null });
    tenantMembershipMock.findMany.mockResolvedValue([membership("a")]);
    await expect(requireTenant()).rejects.toMatchObject({ status: 409 });
  });

  it("o escopo é montado no escritório resolvido", async () => {
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "a" });
    authMock.authorizeInTenant.mockResolvedValue("DEPARTMENT");
    tenantMembershipMock.findMany.mockResolvedValue([membership("a")]);
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([9]);
    await requireTenantPermission("clients", "VIEW");
    expect(permRepoMock.scopeContextFor).toHaveBeenCalledWith(
      9,
      "DEPARTMENT",
      "a",
    );
  });
});
