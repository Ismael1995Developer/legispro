import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  tenantMembership: { findFirst: vi.fn(), findMany: vi.fn() },
  userDepartment: { findMany: vi.fn() },
  role: { findMany: vi.fn() },
  rolePermission: { findMany: vi.fn() },
  userPermissionOverride: { findMany: vi.fn() },
  $queryRaw: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import {
  countActiveUsersManagers,
  getDepartmentPeerIds,
  getEffectivePermissions,
  getSubordinateIds,
  tenantGrant,
} from "./repository";

/** Linha do vínculo como `membershipAuthzSelect` devolve (PR 1B). */
function membershipRow(
  overrides: Partial<{
    id: string;
    tenantId: string;
    rbacStatus: string;
    legacyRole: string;
    roleId: number | null;
    roleTenantId: string | null;
    primaryDepartmentId: number | null;
    departmentTenantId: string | null;
    kind: string;
  }> = {},
) {
  const tenantId = overrides.tenantId ?? "t1";
  const roleId = overrides.roleId === undefined ? 2 : overrides.roleId;
  const primaryDepartmentId =
    overrides.primaryDepartmentId === undefined
      ? null
      : overrides.primaryDepartmentId;
  return {
    id: overrides.id ?? "m1",
    user: { kind: overrides.kind ?? "HUMAN" },
    tenantId,
    rbacStatus: overrides.rbacStatus ?? "ACTIVE",
    legacyRole: overrides.legacyRole ?? "AUTHOR",
    roleId,
    jobRole:
      roleId === null
        ? null
        : {
            tenantId:
              overrides.roleTenantId === undefined
                ? tenantId
                : overrides.roleTenantId,
            isActive: true,
            name: "Advogado",
          },
    primaryDepartmentId,
    primaryDepartment:
      primaryDepartmentId === null
        ? null
        : {
            tenantId:
              overrides.departmentTenantId === undefined
                ? tenantId
                : overrides.departmentTenantId,
            name: "Cível",
          },
    managerUserId: null,
  };
}

describe("getEffectivePermissions — PR 1B (por vínculo)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.rolePermission.findMany.mockResolvedValue([]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
  });

  it("sem escritório, nada — nem consulta o banco", async () => {
    const result = await getEffectivePermissions(7, null);
    expect(result.size).toBe(0);
    expect(prismaMock.tenantMembership.findFirst).not.toHaveBeenCalled();
  });

  it("sem vínculo ativo no escritório, nada", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(null);
    const result = await getEffectivePermissions(7, "t1");
    expect(result.size).toBe(0);
    expect(prismaMock.rolePermission.findMany).not.toHaveBeenCalled();
  });

  it.each(["PENDING", "REVIEW"])(
    "vínculo %s não concede nada (nem cargo nem overrides)",
    async (rbacStatus) => {
      prismaMock.tenantMembership.findFirst.mockResolvedValue(
        membershipRow({ rbacStatus }),
      );
      const result = await getEffectivePermissions(7, "t1");
      expect(result.size).toBe(0);
      expect(prismaMock.rolePermission.findMany).not.toHaveBeenCalled();
      expect(prismaMock.userPermissionOverride.findMany).not.toHaveBeenCalled();
    },
  );

  it("busca o vínculo DAQUELE escritório e os overrides DAQUELE vínculo", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(
      membershipRow({ id: "m-a" }),
    );
    await getEffectivePermissions(7, "t1");
    const [membershipArgs] = prismaMock.tenantMembership.findFirst.mock
      .calls[0] as [{ where: Record<string, unknown> }];
    expect(membershipArgs.where).toEqual({
      userId: 7,
      tenantId: "t1",
      active: true,
      // PR 1C: escritório suspenso/cancelado não dá permissão efetiva.
      tenant: { status: "ACTIVE" },
    });
    const [overrideArgs] = prismaMock.userPermissionOverride.findMany.mock
      .calls[0] as [{ where: Record<string, unknown> }];
    expect(overrideArgs.where).toEqual({ membershipId: "m-a" });
    const [roleArgs] = prismaMock.rolePermission.findMany.mock.calls[0] as [
      { where: { role: { tenantId: string } } },
    ];
    expect(roleArgs.where.role.tenantId).toBe("t1");
  });

  it("cargo de outro escritório no vínculo é ignorado (falha fechada)", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(
      membershipRow({ roleTenantId: "t2" }),
    );
    await getEffectivePermissions(7, "t1");
    expect(prismaMock.rolePermission.findMany).not.toHaveBeenCalled();
  });

  it("combina template do cargo com overrides via o motor real (engine.ts)", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(membershipRow());
    prismaMock.rolePermission.findMany.mockResolvedValue([
      {
        scope: "DEPARTMENT",
        permission: { resource: "clients", action: "VIEW" },
      },
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      {
        effect: "ALLOW",
        scope: "ALL",
        permission: { resource: "finance", action: "VIEW" },
      },
    ]);
    const result = await getEffectivePermissions(7, "t1");
    expect(result.get("clients:view")).toEqual({
      scope: "DEPARTMENT",
      isOverride: false,
    });
    expect(result.get("finance:view")).toEqual({
      scope: "ALL",
      isOverride: true,
    });
  });
});

describe("tenantGrant — atalho de ADMIN só pelo vínculo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.rolePermission.findMany.mockResolvedValue([]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
  });

  it("ADMIN do vínculo = ALL", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(
      membershipRow({ legacyRole: "ADMIN" }),
    );
    await expect(tenantGrant(7, "t1", "finance", "DELETE")).resolves.toEqual({
      scope: "ALL",
      isOverride: false,
    });
  });

  it("ADMIN gravado num vínculo em REVIEW não vale", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(
      membershipRow({ legacyRole: "ADMIN", rbacStatus: "REVIEW" }),
    );
    await expect(tenantGrant(7, "t1", "finance", "VIEW")).resolves.toBeNull();
  });
});

describe("getDepartmentPeerIds — PR 1B (departamentos do escritório)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.userDepartment.findMany.mockResolvedValue([]);
  });

  it("sem departamento neste escritório, só a própria pessoa", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(membershipRow());
    const result = await getDepartmentPeerIds(7, "t1");
    expect(result).toEqual([7]);
    expect(prismaMock.tenantMembership.findMany).not.toHaveBeenCalled();
  });

  it("departamento principal de outro escritório no vínculo é ignorado", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(
      membershipRow({ primaryDepartmentId: 5, departmentTenantId: "t2" }),
    );
    const result = await getDepartmentPeerIds(7, "t1");
    expect(result).toEqual([7]);
  });

  it("adicionais só deste escritório, e pares procurados neste escritório", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(
      membershipRow({ primaryDepartmentId: 1 }),
    );
    prismaMock.userDepartment.findMany
      .mockResolvedValueOnce([{ departmentId: 2 }]) // adicionais da pessoa
      .mockResolvedValueOnce([{ userId: 12 }]); // pares pelos adicionais
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { userId: 10 },
      { userId: 7 },
    ]);
    const result = await getDepartmentPeerIds(7, "t1");
    expect(new Set(result)).toEqual(new Set([7, 10, 12]));
    const [extraArgs] = prismaMock.userDepartment.findMany.mock.calls[0] as [
      { where: { department: { tenantId: string } } },
    ];
    expect(extraArgs.where.department.tenantId).toBe("t1");
    const [peerArgs] = prismaMock.tenantMembership.findMany.mock.calls[0] as [
      { where: { tenantId: string; primaryDepartmentId: { in: number[] } } },
    ];
    expect(peerArgs.where.tenantId).toBe("t1");
    expect(peerArgs.where.primaryDepartmentId.in).toEqual([1, 2]);
    // Só colegas com vínculo ativo e ACTIVE aqui (REVIEW e ex-membros não
    // ampliam o escopo), pelo principal e pelos adicionais.
    expect(peerArgs.where).toMatchObject({
      active: true,
      rbacStatus: "ACTIVE",
    });
    const [peerExtraArgs] = prismaMock.userDepartment.findMany.mock
      .calls[1] as [{ where: Record<string, unknown> }];
    expect(peerExtraArgs.where.user).toEqual({
      tenantMemberships: {
        some: { tenantId: "t1", active: true, rbacStatus: "ACTIVE" },
      },
    });
  });

  it("vínculo em REVIEW não tem departamento", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(
      membershipRow({ primaryDepartmentId: 1, rbacStatus: "REVIEW" }),
    );
    expect(await getDepartmentPeerIds(7, "t1")).toEqual([7]);
  });
});

describe("getSubordinateIds — PR 1B (gestor do escritório)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sem vínculo ACTIVE, só a própria pessoa (nem consulta a hierarquia)", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(
      membershipRow({ rbacStatus: "REVIEW" }),
    );
    expect(await getSubordinateIds(7, "t1")).toEqual([7]);
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("percorre a hierarquia do vínculo", async () => {
    prismaMock.tenantMembership.findFirst.mockResolvedValue(membershipRow());
    prismaMock.$queryRaw.mockResolvedValue([{ id: 8 }, { id: 9 }]);
    expect(new Set(await getSubordinateIds(7, "t1"))).toEqual(
      new Set([7, 8, 9]),
    );
  });
});

describe("countActiveUsersManagers — BUG-011 + PR 1B (vínculo)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
  });

  it("zero quando nenhum cargo ativo tem users:manage e ninguém tem override ALLOW", async () => {
    prismaMock.role.findMany.mockResolvedValue([]);
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { id: "m1", roleId: null },
      { id: "m2", roleId: 9 },
    ]);
    expect(await countActiveUsersManagers("t1")).toBe(0);
  });

  it("conta vínculos ACTIVE de pessoas ativas, excluindo a pessoa informada", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { id: "m10", roleId: 1 },
      { id: "m11", roleId: 1 },
    ]);
    expect(await countActiveUsersManagers("t1", 5)).toBe(2);
    const [args] = prismaMock.tenantMembership.findMany.mock.calls[0] as [
      { where: Record<string, unknown> },
    ];
    expect(args.where).toMatchObject({
      tenantId: "t1",
      active: true,
      rbacStatus: "ACTIVE",
      user: { status: "ACTIVE" },
      userId: { not: 5 },
    });
  });

  it("BUG-011 (falso positivo): cargo concede, override DENY do vínculo tira", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { id: "m10", roleId: 1 },
      { id: "m11", roleId: 1 },
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      { membershipId: "m11", effect: "DENY" },
    ]);
    expect(await countActiveUsersManagers("t1")).toBe(1);
  });

  it("BUG-011 (falso negativo): override ALLOW do vínculo conta", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { id: "m20", roleId: 2 },
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      { membershipId: "m20", effect: "ALLOW" },
    ]);
    expect(await countActiveUsersManagers("t1")).toBe(1);
  });

  it("overrides lidos pelos vínculos deste escritório, nunca pela pessoa", async () => {
    prismaMock.role.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { id: "m10", roleId: 1 },
    ]);
    await countActiveUsersManagers("tenant-a");
    const [roleArgs] = prismaMock.role.findMany.mock.calls[0] as [
      { where: { tenantId: string } },
    ];
    expect(roleArgs.where.tenantId).toBe("tenant-a");
    const [overrideArgs] = prismaMock.userPermissionOverride.findMany.mock
      .calls[0] as [{ where: Record<string, unknown> }];
    expect(overrideArgs.where).toMatchObject({
      membershipId: { in: ["m10"] },
    });
    expect(overrideArgs.where).not.toHaveProperty("userId");
  });
});
