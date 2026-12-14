import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import type { EffectivePermissionSet } from "@/lib/permissions/engine";

const repoMock = vi.hoisted(() => ({
  getEffectivePermissions:
    vi.fn<
      (
        userId: number,
        tenantId: string | null,
      ) => Promise<EffectivePermissionSet>
    >(),
  countActiveUsersManagers:
    vi.fn<(excludeUserId?: number) => Promise<number>>(),
}));
// PR 1B: o resto do módulo (montagem do RBAC do vínculo) é o real.
vi.mock("@/lib/permissions/repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/permissions/repository")>()),
  ...repoMock,
}));

/** Vínculo ativo no escritório "t1", como `getCurrentUser` lê (PR 1B). */
function membership(
  overrides: Partial<{
    legacyRole: string;
    rbacStatus: string;
    jobRole: { name: string; isActive: boolean; tenantId?: string } | null;
  }> = {},
) {
  const jobRole =
    overrides.jobRole === undefined
      ? { name: "Secretaria", isActive: true }
      : overrides.jobRole;
  return {
    id: "m1",
    tenantId: "t1",
    user: { kind: "HUMAN" },
    rbacStatus: overrides.rbacStatus ?? "ACTIVE",
    legacyRole: overrides.legacyRole ?? "AUTHOR",
    roleId: jobRole ? 10 : null,
    jobRole: jobRole ? { tenantId: "t1", ...jobRole } : null,
    primaryDepartmentId: null,
    primaryDepartment: null,
    managerUserId: null,
  };
}

const userMock = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: userMock } }));

// getSession()/getCurrentUser() leem o cookie via next/headers, que exige um
// request-scope do Next inexistente ao chamar direto num teste de unidade.
const cookieStoreMock = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStoreMock),
}));

const {
  assertCanGrant,
  assertCanGrantAll,
  assertNotLastUsersManager,
  AuthError,
  signToken,
  verifyToken,
  getCurrentUser,
  requireStaff,
  requirePermission,
  requireAuth,
} = await import("./auth");

describe("assertCanGrant — anti-escalada (Épico 50)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ADMIN legado sempre pode conceder, sem sequer consultar o motor de permissões", async () => {
    await expect(
      assertCanGrant(
        { id: 1, role: "ADMIN", tenantId: "t1" },
        "t1",
        "users",
        "MANAGE",
      ),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("permite conceder uma permissão que o próprio concedente possui", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:view", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrant(
        { id: 2, role: "AUTHOR", tenantId: "t1" },
        "t1",
        "clients",
        "VIEW",
      ),
    ).resolves.toBeUndefined();
  });

  it("bloqueia conceder uma permissão que o concedente NÃO possui — núcleo do anti-escalada", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(new Map());
    await expect(
      assertCanGrant(
        { id: 2, role: "AUTHOR", tenantId: "t1" },
        "t1",
        "users",
        "MANAGE",
      ),
    ).rejects.toThrow(AuthError);
  });

  it("não basta ter a MESMA ação em outro recurso — checagem é resource+action, não só action", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:manage", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrant(
        { id: 2, role: "AUTHOR", tenantId: "t1" },
        "t1",
        "users",
        "MANAGE",
      ),
    ).rejects.toThrow(AuthError);
  });
});

describe("assertCanGrantAll — anti-escalada em lote (Épico 50, bug do 'selecionar todas')", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ADMIN legado sempre pode, sem consultar o motor mesmo com muitos grants", async () => {
    const grants = Array.from({ length: 100 }, () => ({
      resource: "clients",
      action: "VIEW" as const,
    }));
    await expect(
      assertCanGrantAll({ id: 1, role: "ADMIN", tenantId: "t1" }, "t1", grants),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("array vazio não consulta o banco", async () => {
    await expect(
      assertCanGrantAll({ id: 2, role: "AUTHOR", tenantId: "t1" }, "t1", []),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("busca o conjunto efetivo do concedente UMA ÚNICA VEZ, mesmo com dezenas de grants — não uma consulta por item", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([
        ["clients:view", { scope: "ALL", isOverride: false }],
        ["processes:view", { scope: "ALL", isOverride: false }],
      ]),
    );
    const grants = Array.from({ length: 50 }, () => ({
      resource: "clients",
      action: "VIEW" as const,
    }));
    await expect(
      assertCanGrantAll(
        { id: 2, role: "AUTHOR", tenantId: "t1" },
        "t1",
        grants,
      ),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).toHaveBeenCalledTimes(1);
  });

  it("bloqueia no primeiro grant que o concedente não possui, sem precisar checar o resto", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:view", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrantAll({ id: 2, role: "AUTHOR", tenantId: "t1" }, "t1", [
        { resource: "clients", action: "VIEW" },
        { resource: "users", action: "MANAGE" },
      ]),
    ).rejects.toThrow(AuthError);
  });
});

describe("assertNotLastUsersManager — Épico 07/51", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("permite quando ainda sobra ao menos 1 gestor de usuários além do alvo", async () => {
    repoMock.countActiveUsersManagers.mockResolvedValue(1);
    await expect(assertNotLastUsersManager(5, "t1")).resolves.toBeUndefined();
    expect(repoMock.countActiveUsersManagers).toHaveBeenCalledWith("t1", 5);
  });

  it("bloqueia quando o usuário sendo removido/rebaixado é o último gestor", async () => {
    repoMock.countActiveUsersManagers.mockResolvedValue(0);
    await expect(assertNotLastUsersManager(5, "t1")).rejects.toThrow(AuthError);
  });
});

describe("signToken/verifyToken — BUG-002 (sem fallback hardcoded de JWT_SECRET)", () => {
  const ORIGINAL_SECRET = process.env.JWT_SECRET;

  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_SECRET;
  });

  it("assina e verifica corretamente quando JWT_SECRET está configurado", () => {
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
    const token = signToken({ userId: 1, email: "a@b.com", role: "ADMIN" });
    const payload = verifyToken(token);
    expect(payload?.userId).toBe(1);
    expect(payload?.role).toBe("ADMIN");
  });

  it("signToken lança (não assina com segredo previsível) quando JWT_SECRET está ausente", () => {
    delete process.env.JWT_SECRET;
    expect(() =>
      signToken({ userId: 1, email: "a@b.com", role: "ADMIN" }),
    ).toThrow(/JWT_SECRET/);
  });

  it("verifyToken lança (não trata como 'token inválido') quando JWT_SECRET está ausente", () => {
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
    const token = signToken({ userId: 1, email: "a@b.com", role: "ADMIN" });
    delete process.env.JWT_SECRET;
    expect(() => verifyToken(token)).toThrow(/JWT_SECRET/);
  });

  it("um token forjado com o antigo valor hardcoded nunca é aceito", () => {
    process.env.JWT_SECRET = "segredo-real-da-producao";
    const forged = jwt.sign(
      { userId: 1, email: "atacante@x.com", role: "ADMIN" },
      "your-secret-key-here",
    );
    expect(verifyToken(forged)).toBeNull();
  });
});

describe("getCurrentUser/requireStaff — BUG-010 (cargo inativo não deve manter acesso)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
  });

  function mockSession(userId: number) {
    const token = signToken({ userId, email: "u@x.com", role: "AUTHOR" });
    cookieStoreMock.get.mockReturnValue({ value: token });
  }

  const baseUserRow = {
    id: 1,
    name: "Fulano",
    email: "u@x.com",
    bio: null,
    avatar: null,
    status: "ACTIVE",
    mustChangePassword: false,
    sessionsInvalidatedAt: null,
    // Feature-049: conta que já declarou maioridade (não fica pendente).
    kind: "HUMAN",
    adultDeclaredAt: new Date("2026-11-01T00:00:00Z"),
  };

  it("cargo ATIVO: jobRoleName vem preenchido e requireStaff passa", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      // Papel legado AUTHOR: só o cargo novo dava acesso de staff.
      tenantMemberships: [membership()],
    });

    const user = await getCurrentUser();
    expect(user?.jobRoleName).toBe("Secretaria");
    await expect(requireStaff()).resolves.toMatchObject({
      jobRoleName: "Secretaria",
    });
  });

  it("BUG-010: cargo DESATIVADO — jobRoleName vira null e requireStaff passa a bloquear", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      tenantMemberships: [
        membership({ jobRole: { name: "Secretaria", isActive: false } }),
      ],
    });

    const user = await getCurrentUser();
    expect(user?.jobRoleName).toBeNull();
    await expect(requireStaff()).rejects.toThrow(AuthError);
  });

  it("papel legado ADMIN continua passando em requireStaff independente do cargo novo", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      tenantMemberships: [
        membership({
          legacyRole: "ADMIN",
          jobRole: { name: "Secretaria", isActive: false },
        }),
      ],
    });

    await expect(requireStaff()).resolves.toBeDefined();
  });
});

describe("requireStaff/requirePermission — BUG-009 (continuação): mustChangePassword bloqueia chamada direta de API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
  });

  function mockSession(userId: number) {
    const token = signToken({ userId, email: "u@x.com", role: "AUTHOR" });
    cookieStoreMock.get.mockReturnValue({ value: token });
  }

  const baseUserRow = {
    id: 1,
    name: "Fulano",
    email: "u@x.com",
    bio: null,
    avatar: null,
    status: "ACTIVE",
    sessionsInvalidatedAt: null,
    // Feature-049: conta que já declarou maioridade (não fica pendente).
    kind: "HUMAN",
    adultDeclaredAt: new Date("2026-11-01T00:00:00Z"),
    tenantMemberships: [membership()],
  };

  it("mustChangePassword=true: requireStaff() bloqueia com 403, antes chamada direta à API funcionava normalmente", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      mustChangePassword: true,
    });

    await expect(requireStaff()).rejects.toThrow(AuthError);
    await expect(requireStaff()).rejects.toMatchObject({ status: 403 });
  });

  it("mustChangePassword=true: requirePermission() bloqueia ANTES de sequer consultar o motor de permissões (fail-fast, nem ADMIN escapa)", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      tenantMemberships: [membership({ legacyRole: "ADMIN" })],
      mustChangePassword: true,
    });

    await expect(requirePermission("clients", "VIEW")).rejects.toThrow(
      AuthError,
    );
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("mustChangePassword=false: requireStaff()/requirePermission() passam normalmente (sem regressão)", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      mustChangePassword: false,
    });
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:view", { scope: "ALL", isOverride: false }]]),
    );

    await expect(requireStaff()).resolves.toBeDefined();
    await expect(requirePermission("clients", "VIEW")).resolves.toMatchObject({
      scope: "ALL",
    });
  });

  it("Feature-049: sem declaração de maioridade, requireStaff()/requirePermission() bloqueiam com 403; requireAuth() puro não (a tela de completar usa só ele)", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      tenantMemberships: [membership({ legacyRole: "ADMIN" })],
      adultDeclaredAt: null,
    });

    await expect(requireStaff()).rejects.toMatchObject({ status: 403 });
    await expect(requirePermission("clients", "VIEW")).rejects.toMatchObject({
      status: 403,
    });
    await expect(requireAuth()).resolves.toMatchObject({ adultPending: true });
  });

  it("agente de IA não tem sessão, nem com cookie válido e conta ativa", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      kind: "AI",
      adultDeclaredAt: null,
    });

    await expect(requireAuth()).rejects.toMatchObject({ status: 401 });
  });

  it("mustChangePassword=true: requireAuth() puro NÃO bloqueia — é o que mantém /api/painel/perfil/senha acessível para o usuário conseguir trocar a senha", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      mustChangePassword: true,
    });

    await expect(requireAuth()).resolves.toMatchObject({
      mustChangePassword: true,
    });
  });
});

describe("PR 1B — RBAC do vínculo do escritório ativo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Segredo só de teste, gerado (não é credencial).
    process.env.JWT_SECRET = "t".repeat(40);
    const token = signToken({ userId: 1, email: "u@x.com", role: "ADMIN" });
    cookieStoreMock.get.mockImplementation((name: string) =>
      name === "active_tenant_id" ? undefined : { value: token },
    );
  });

  const row = {
    id: 1,
    name: "Fulano",
    email: "u@x.com",
    bio: null,
    avatar: null,
    status: "ACTIVE",
    mustChangePassword: false,
    sessionsInvalidatedAt: null,
    kind: "HUMAN",
    adultDeclaredAt: new Date("2026-11-01T00:00:00Z"),
  };

  it("o papel e o cargo vêm do vínculo, não do JWT nem do User global", async () => {
    userMock.findUnique.mockResolvedValue({
      ...row,
      tenantMemberships: [membership({ legacyRole: "LAWYER" })],
    });
    const user = await getCurrentUser();
    expect(user).toMatchObject({
      role: "LAWYER",
      tenantId: "t1",
      membershipId: "m1",
      jobRoleName: "Secretaria",
    });
  });

  it("vínculo em REVIEW: sem papel, sem cargo e nenhuma permissão consultada", async () => {
    userMock.findUnique.mockResolvedValue({
      ...row,
      tenantMemberships: [
        membership({ legacyRole: "ADMIN", rbacStatus: "REVIEW" }),
      ],
    });
    const user = await getCurrentUser();
    expect(user).toMatchObject({
      role: "AUTHOR",
      jobRoleName: null,
      rbacStatus: "REVIEW",
    });
    repoMock.getEffectivePermissions.mockResolvedValue(new Map());
    await expect(requirePermission("clients", "VIEW")).rejects.toMatchObject({
      status: 403,
    });
  });

  it("cargo de OUTRO escritório no vínculo não vale (falha fechada)", async () => {
    userMock.findUnique.mockResolvedValue({
      ...row,
      tenantMemberships: [
        membership({
          jobRole: { name: "Administrador", isActive: true, tenantId: "t2" },
        }),
      ],
    });
    const user = await getCurrentUser();
    expect(user).toMatchObject({ roleId: null, jobRoleName: null });
  });

  it("dois escritórios sem seleção: nenhum papel, nenhum escritório, nenhuma permissão", async () => {
    userMock.findUnique.mockResolvedValue({
      ...row,
      tenantMemberships: [
        membership({ legacyRole: "ADMIN" }),
        { ...membership({ legacyRole: "ADMIN" }), id: "m2", tenantId: "t2" },
      ],
    });
    const user = await getCurrentUser();
    expect(user).toMatchObject({ role: "AUTHOR", tenantId: null });
    await expect(requirePermission("clients", "VIEW")).rejects.toMatchObject({
      status: 403,
    });
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("o cookie escolhe entre vínculos reais: ADMIN em t2 não vira ADMIN em t1", async () => {
    const token = signToken({ userId: 1, email: "u@x.com", role: "ADMIN" });
    cookieStoreMock.get.mockImplementation((name: string) =>
      name === "active_tenant_id" ? { value: "t1" } : { value: token },
    );
    userMock.findUnique.mockResolvedValue({
      ...row,
      tenantMemberships: [
        membership({ legacyRole: "AUTHOR" }),
        {
          ...membership({ legacyRole: "ADMIN" }),
          id: "m2",
          tenantId: "t2",
        },
      ],
    });
    const user = await getCurrentUser();
    expect(user).toMatchObject({ role: "AUTHOR", tenantId: "t1" });
  });

  it("concedente só concede no escritório em que o papel dele vale", async () => {
    await expect(
      assertCanGrant(
        { id: 1, role: "ADMIN", tenantId: "t1" },
        "t2",
        "users",
        "MANAGE",
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      assertCanGrantAll({ id: 1, role: "ADMIN", tenantId: null }, "t1", []),
    ).rejects.toMatchObject({ status: 403 });
  });
});
