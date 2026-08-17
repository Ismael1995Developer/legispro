import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  role: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  rolePermission: {
    findFirst: vi.fn(),
    deleteMany: vi.fn(),
  },
  user: {
    count: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { updateRole, RoleError } from "./repository";
import type { UpdateRoleInput } from "./validation";

const baseInput: UpdateRoleInput = {
  name: "Administrador",
  description: undefined,
  permissions: [],
};

function mockGetRoleReturn(overrides: Record<string, unknown> = {}) {
  prismaMock.role.findUnique.mockResolvedValueOnce({
    id: 1,
    name: "Administrador",
    description: null,
    isSystem: true,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    permissions: [],
    _count: { users: 0 },
    ...overrides,
  });
}

describe("updateRole — proteção do último cargo com users:manage (Épico 12)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.role.findFirst.mockResolvedValue(null); // sem conflito de nome
    prismaMock.rolePermission.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.auditLog.create.mockResolvedValue({});
  });

  it("bloqueia remover users:manage do último cargo ativo que concede essa permissão", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([]); // nenhum outro cargo concede

    await expect(
      updateRole(1, { ...baseInput, permissions: [] }, 10),
    ).rejects.toThrow(RoleError);
    expect(prismaMock.role.update).not.toHaveBeenCalled();
    expect(prismaMock.user.count).not.toHaveBeenCalled();
  });

  it("bloqueia desativar o último cargo ativo que concede users:manage", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([]);

    await expect(
      updateRole(
        1,
        {
          ...baseInput,
          isActive: false,
          permissions: [{ resource: "users", action: "MANAGE", scope: "ALL" }],
        },
        10,
      ),
    ).rejects.toThrow(RoleError);
    expect(prismaMock.role.update).not.toHaveBeenCalled();
  });

  it("permite remover users:manage quando outro cargo ativo já concede", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "Administrador",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue({ id: 99 });
    prismaMock.role.findMany.mockResolvedValue([{ id: 2 }]); // outro cargo ativo
    prismaMock.user.count.mockResolvedValue(1); // com usuário ativo nele
    prismaMock.role.update.mockResolvedValue({});
    mockGetRoleReturn();

    const result = await updateRole(1, { ...baseInput, permissions: [] }, 10);
    expect(result.id).toBe(1);
    expect(prismaMock.role.update).toHaveBeenCalledTimes(1);
  });

  it("não bloqueia edição comum de cargo que nunca teve users:manage", async () => {
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Secretaria",
      isSystem: true,
      isActive: true,
    });
    prismaMock.rolePermission.findFirst.mockResolvedValue(null); // nunca teve
    prismaMock.role.update.mockResolvedValue({});
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "Secretaria",
      description: "Nova descrição",
      isSystem: true,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      permissions: [],
      _count: { users: 0 },
    });

    const result = await updateRole(
      3,
      { name: "Secretaria", description: "Nova descrição", permissions: [] },
      10,
    );
    expect(result.id).toBe(3);
    expect(prismaMock.role.findMany).not.toHaveBeenCalled(); // guard nem chegou a consultar
  });
});
