import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  role: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  rolePermission: {
    findFirst: vi.fn(),
    deleteMany: vi.fn(),
    createMany: vi.fn(),
  },
  permission: {
    findMany: vi.fn(),
    createMany: vi.fn(),
  },
  tenantMembership: {
    findMany: vi.fn(),
  },
  userPermissionOverride: {
    findMany: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  // BUG-021/022: `$transaction` roda o callback passando o próprio mock como
  // `tx` — role.update/create/delete, syncPermissions e recordAudit precisam
  // estar todos dentro da MESMA chamada de `$transaction` (verificado nos
  // testes abaixo), não como operações soltas.
  $transaction: vi.fn(async (cb: (tx: unknown) => unknown) => cb(prismaMock)),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { createRole, deleteRole, updateRole, RoleError } from "./repository";
import type { UpdateRoleInput } from "./validation";

const TENANT = "t1";

const baseInput: UpdateRoleInput = {
  name: "Administrador",
  description: undefined,
  permissions: [],
};

/**
 * Fase 1.2E (MT-4) — `getRole()` (chamado no fim de createRole/updateRole)
 * passou a usar `role.findFirst` (antes era `findUnique`) — MESMO mock que a
 * checagem de posse (`existing`) e a de nome duplicado (`conflict`) agora
 * usam. Por isso cada teste que chega até o fim precisa enfileirar os
 * valores de `findFirst` NA ORDEM EXATA em que a função os consome: 1)
 * existing/posse, 2) conflict (nome duplicado, normalmente null), 3) getRole
 * final. Esta função só cobre o passo 3 — os passos 1/2 são enfileirados
 * explicitamente em cada teste, na ordem certa.
 */
function mockGetRoleReturn(overrides: Record<string, unknown> = {}) {
  prismaMock.role.findFirst.mockResolvedValueOnce({
    id: 1,
    name: "Administrador",
    description: null,
    isSystem: true,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    permissions: [],
    _count: { memberships: 0 },
    ...overrides,
  });
}

describe("updateRole — proteção do último cargo com users:manage (Épico 12)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.role.findFirst.mockResolvedValue(null); // default: sem conflito de nome
    prismaMock.rolePermission.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.auditLog.create.mockResolvedValue({});
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
  });

  it("bloqueia remover users:manage do último cargo ativo que concede essa permissão", async () => {
    prismaMock.role.findFirst.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    }); // existing (posse) — conflict cai no blanket null default
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([]); // nenhum outro cargo concede
    // BUG-011: mesmo com zero cargos concedendo, ainda é preciso checar
    // overrides pessoais antes de decidir — por isso `tenantMembership.findMany` roda
    // sempre; aqui ninguém tem override ALLOW, então a contagem dá 0 mesmo.
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { id: "m20", roleId: 2 },
    ]);

    await expect(
      updateRole(1, { ...baseInput, permissions: [] }, 10, TENANT),
    ).rejects.toThrow(RoleError);
    expect(prismaMock.role.update).not.toHaveBeenCalled();
  });

  it("bloqueia desativar o último cargo ativo que concede users:manage", async () => {
    prismaMock.role.findFirst.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([]);
    prismaMock.tenantMembership.findMany.mockResolvedValue([]);

    await expect(
      updateRole(
        1,
        {
          ...baseInput,
          isActive: false,
          permissions: [{ resource: "users", action: "MANAGE", scope: "ALL" }],
        },
        10,
        TENANT,
      ),
    ).rejects.toThrow(RoleError);
    expect(prismaMock.role.update).not.toHaveBeenCalled();
  });

  it("permite remover users:manage quando outro cargo ativo já concede", async () => {
    prismaMock.role.findFirst.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    }); // existing
    prismaMock.role.findFirst.mockResolvedValueOnce(null); // conflict
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([{ id: 2 }]); // outro cargo ativo
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { id: "m30", roleId: 2 },
    ]); // vínculo ativo nele
    prismaMock.role.update.mockResolvedValue({});
    mockGetRoleReturn(); // getRole final

    const result = await updateRole(
      1,
      { ...baseInput, permissions: [] },
      10,
      TENANT,
    );
    expect(result.id).toBe(1);
    expect(prismaMock.role.update).toHaveBeenCalledTimes(1);
  });

  it("BUG-011: não bloqueia quando o cargo perde users:manage mas alguém tem ALLOW pessoal (override cobre a lacuna)", async () => {
    prismaMock.role.findFirst.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    }); // existing
    prismaMock.role.findFirst.mockResolvedValueOnce(null); // conflict
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([]); // nenhum OUTRO cargo concede...
    prismaMock.tenantMembership.findMany.mockResolvedValue([
      { id: "m40", roleId: 3 },
    ]);
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([
      { membershipId: "m40", effect: "ALLOW" }, // ...mas este usuário tem override pessoal
    ]);
    prismaMock.role.update.mockResolvedValue({});
    mockGetRoleReturn();

    const result = await updateRole(
      1,
      { ...baseInput, permissions: [] },
      10,
      TENANT,
    );
    expect(result.id).toBe(1);
    expect(prismaMock.role.update).toHaveBeenCalledTimes(1);
  });

  it("não bloqueia edição comum de cargo que nunca teve users:manage", async () => {
    prismaMock.role.findFirst.mockResolvedValueOnce({
      id: 3,
      name: "Secretaria",
      isSystem: true,
      isActive: true,
    }); // existing
    prismaMock.role.findFirst.mockResolvedValueOnce(null); // conflict
    prismaMock.rolePermission.findFirst.mockResolvedValue(null); // nunca teve
    prismaMock.role.update.mockResolvedValue({});
    prismaMock.role.findFirst.mockResolvedValueOnce({
      id: 3,
      name: "Secretaria",
      description: "Nova descrição",
      isSystem: true,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      permissions: [],
      _count: { memberships: 0 },
    }); // getRole final

    const result = await updateRole(
      3,
      { name: "Secretaria", description: "Nova descrição", permissions: [] },
      10,
      TENANT,
    );
    expect(result.id).toBe(3);
    expect(prismaMock.role.findMany).not.toHaveBeenCalled(); // guard nem chegou a consultar
  });
});

describe("createRole/updateRole/deleteRole — BUG-021/022 (atomicidade)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.role.findFirst.mockResolvedValue(null);
    prismaMock.rolePermission.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.userPermissionOverride.findMany.mockResolvedValue([]);
  });

  it("createRole: role.create, sincronização de permissões e audit acontecem dentro de UMA ÚNICA $transaction", async () => {
    // checagem de nome duplicado é role.findFirst (compound unique
    // [tenantId, name], Fase 1.1) — enfileirada explicitamente como null
    // (1ª chamada); o blanket default do beforeEach não serve aqui porque
    // `mockGetRoleReturn` abaixo já enfileira um valor para a 2ª chamada
    // ANTES de `createRole` rodar, e a fila do once() é consumida na ordem
    // em que os valores foram enfileirados, não na ordem "lógica" das
    // chamadas dentro da função.
    prismaMock.role.findFirst.mockResolvedValueOnce(null);
    prismaMock.role.create.mockResolvedValue({ id: 5, name: "Financeiro" });
    mockGetRoleReturn({ id: 5, name: "Financeiro" }); // getRole() final (2ª chamada)

    await createRole(
      { name: "Financeiro", description: undefined, permissions: [] },
      10,
      TENANT,
    );

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.role.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
    // A ordem das chamadas mockadas prova que tudo aconteceu DENTRO do
    // callback de $transaction, não antes/depois dele.
    const txCallOrder = prismaMock.$transaction.mock.invocationCallOrder[0];
    const createCallOrder = prismaMock.role.create.mock.invocationCallOrder[0];
    const auditCallOrder =
      prismaMock.auditLog.create.mock.invocationCallOrder[0];
    expect(createCallOrder).toBeGreaterThan(txCallOrder);
    expect(auditCallOrder).toBeGreaterThan(txCallOrder);
  });

  it("updateRole: role.update, sincronização e audit na mesma $transaction", async () => {
    prismaMock.role.findFirst.mockResolvedValueOnce({
      id: 1,
      name: "Secretaria",
      isSystem: false,
      isActive: true,
    }); // existing
    prismaMock.role.findFirst.mockResolvedValueOnce(null); // conflict
    prismaMock.rolePermission.findFirst.mockResolvedValue(null); // nunca teve users:manage
    prismaMock.role.update.mockResolvedValue({});
    mockGetRoleReturn({ id: 1, name: "Secretaria" }); // getRole final

    await updateRole(
      1,
      { name: "Secretaria", description: undefined, permissions: [] },
      10,
      TENANT,
    );

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.role.update).toHaveBeenCalledTimes(1);
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("deleteRole: delete e audit na mesma $transaction", async () => {
    prismaMock.role.findFirst.mockResolvedValueOnce({
      id: 7,
      name: "Cargo Teste",
      isSystem: false,
      _count: { memberships: 0 },
    });
    prismaMock.role.delete.mockResolvedValue({});

    await deleteRole(7, 10, TENANT);

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.role.delete).toHaveBeenCalledWith({ where: { id: 7 } });
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
  });
});
