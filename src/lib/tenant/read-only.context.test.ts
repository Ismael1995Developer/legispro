import { beforeEach, describe, expect, it, vi } from "vitest";

/** A5.6 — somente leitura no servidor: camada da ação e do método HTTP. */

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

const membershipMock = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { tenantMembership: membershipMock, tenant: { findFirst: vi.fn() } },
}));
vi.mock("@/lib/platform/support-session", () => ({
  readSupportClaim: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/lib/platform/support-access", () => ({
  supportSessionAllows: vi.fn(),
}));
vi.mock("@/lib/permissions/repository", () => ({
  scopeContextFor: vi.fn(async (userId: number) => ({
    userId,
    departmentPeerIds: [],
  })),
}));

const headerBag = vi.hoisted(() => ({ values: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: vi
    .fn()
    .mockResolvedValue({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }),
  headers: vi.fn(async () => ({
    get: (name: string) => headerBag.values.get(name) ?? null,
  })),
}));

const {
  resolveTenantContext,
  requireTenantPermission,
  assertActiveTenantWritable,
} = await import("./context");

function office(entitlements: unknown) {
  membershipMock.findMany.mockResolvedValue([
    {
      id: "m1",
      tenantId: "t1",
      role: "owner",
      tenant: { id: "t1", slug: "t1", name: "T1", entitlements },
    },
  ]);
}

describe("somente leitura — resolveTenantContext (método HTTP do middleware)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headerBag.values.clear();
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "t1" });
    authMock.authorizeInTenant.mockResolvedValue("ALL");
  });

  it("consulta (GET) em somente leitura passa e expõe readOnly", async () => {
    office({ modules: ["essencial"], mode: "read_only" });
    const ctx = await resolveTenantContext(9);
    expect(ctx.readOnly).toBe(true);
  });

  it("escrita em rota que não passa por requireTenantPermission é recusada", async () => {
    office({ modules: ["essencial"], mode: "read_only" });
    headerBag.values.set("x-lp-mutation", "1");
    headerBag.values.set("x-lp-path", "/api/painel/config/escritorio");
    await expect(resolveTenantContext(9)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("escrita em rota de exceção (contratação) passa", async () => {
    office({ modules: ["essencial"], mode: "read_only" });
    headerBag.values.set("x-lp-mutation", "1");
    headerBag.values.set("x-lp-path", "/api/painel/plano/extras");
    await expect(resolveTenantContext(9)).resolves.toMatchObject({
      readOnly: true,
    });
  });

  it("escritório normal escreve normalmente", async () => {
    office({ modules: ["essencial"] });
    headerBag.values.set("x-lp-mutation", "1");
    headerBag.values.set("x-lp-path", "/api/painel/clientes");
    await expect(resolveTenantContext(9)).resolves.toMatchObject({
      readOnly: false,
    });
  });
});

describe("somente leitura — rota que só exige login (upload)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headerBag.values.clear();
    headerBag.values.set("x-lp-mutation", "1");
    headerBag.values.set("x-lp-path", "/api/painel/upload");
  });

  it("recusa com o escritório em somente leitura", async () => {
    office({ modules: ["essencial"], mode: "read_only" });
    await expect(assertActiveTenantWritable(9)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("passa com escritório normal e para quem não tem escritório", async () => {
    office({ modules: ["essencial"] });
    await expect(assertActiveTenantWritable(9)).resolves.toBeUndefined();
    membershipMock.findMany.mockResolvedValue([]);
    await expect(assertActiveTenantWritable(9)).resolves.toBeUndefined();
  });
});

describe("somente leitura — requireTenantPermission (ação RBAC)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headerBag.values.clear();
    authMock.requireAuth.mockResolvedValue({ id: 9, tenantId: "t1" });
    authMock.authorizeInTenant.mockResolvedValue("ALL");
  });

  it("VIEW e EXPORT passam; CREATE/EDIT/DELETE/MANAGE são recusados", async () => {
    office({ modules: ["essencial"], mode: "read_only" });
    await expect(
      requireTenantPermission("clients", "VIEW"),
    ).resolves.toBeDefined();
    await expect(
      requireTenantPermission("clients", "EXPORT"),
    ).resolves.toBeDefined();
    for (const action of ["CREATE", "EDIT", "DELETE", "MANAGE"] as const) {
      await expect(
        requireTenantPermission("clients", action),
      ).rejects.toMatchObject({
        status: 403,
      });
    }
  });

  it("escritório normal: todas as ações seguem as regras de sempre", async () => {
    office({ modules: ["essencial"] });
    await expect(
      requireTenantPermission("clients", "CREATE"),
    ).resolves.toBeDefined();
  });
});
