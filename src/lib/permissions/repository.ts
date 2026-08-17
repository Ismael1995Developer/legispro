/**
 * Acesso a banco para o sistema de permissões — sempre busca fresco
 * (nenhum cache: `getCurrentUser()` já faz lookup por requisição, e mudança
 * crítica de permissão precisa refletir imediatamente — Épico 62/63).
 */

import { prisma } from "@/lib/prisma";
import {
  computeEffectivePermissions,
  type EffectivePermissionSet,
} from "./engine";

/** Permissões efetivas de um usuário (template do cargo + overrides). */
export async function getEffectivePermissions(
  userId: number,
): Promise<EffectivePermissionSet> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { roleId: true },
  });

  const [roleGrants, overrides] = await Promise.all([
    user?.roleId
      ? prisma.rolePermission.findMany({
          where: { roleId: user.roleId, role: { isActive: true } },
          select: {
            scope: true,
            permission: { select: { resource: true, action: true } },
          },
        })
      : Promise.resolve([]),
    prisma.userPermissionOverride.findMany({
      where: { userId },
      select: {
        effect: true,
        scope: true,
        permission: { select: { resource: true, action: true } },
      },
    }),
  ]);

  return computeEffectivePermissions(
    roleGrants.map((g) => ({
      resource: g.permission.resource,
      action: g.permission.action,
      scope: g.scope,
    })),
    overrides.map((o) => ({
      resource: o.permission.resource,
      action: o.permission.action,
      effect: o.effect as "ALLOW" | "DENY",
      scope: o.scope,
    })),
  );
}

/** IDs de todos os usuários do mesmo departamento (principal OU adicional) —
 * base do escopo DEPARTMENT. Inclui o próprio usuário. */
export async function getDepartmentPeerIds(userId: number): Promise<number[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      primaryDepartmentId: true,
      additionalDepartments: { select: { departmentId: true } },
    },
  });
  const departmentIds = [
    ...(user?.primaryDepartmentId ? [user.primaryDepartmentId] : []),
    ...(user?.additionalDepartments.map((d) => d.departmentId) ?? []),
  ];
  if (departmentIds.length === 0) return [userId];

  const peers = await prisma.user.findMany({
    where: {
      OR: [
        { primaryDepartmentId: { in: departmentIds } },
        {
          additionalDepartments: {
            some: { departmentId: { in: departmentIds } },
          },
        },
      ],
    },
    select: { id: true },
  });
  const ids = new Set(peers.map((p) => p.id));
  ids.add(userId);
  return Array.from(ids);
}

/** Último administrador ativo — usado tanto pela proteção de auto-remoção
 * quanto para impedir o sistema de ficar sem ninguém que gerencie usuários.
 * "Admin" aqui é definido por PERMISSÃO (`users:manage`), não pelo nome do
 * cargo — um cargo customizado com essa permissão também conta, o que é o
 * comportamento correto num sistema com cargos customizáveis. */
export async function countActiveUsersManagers(
  excludeUserId?: number,
): Promise<number> {
  const roleIdsWithManage = await prisma.role.findMany({
    where: {
      isActive: true,
      permissions: {
        some: {
          permission: { resource: "users", action: "MANAGE" },
        },
      },
    },
    select: { id: true },
  });
  if (roleIdsWithManage.length === 0) return 0;

  return prisma.user.count({
    where: {
      status: "ACTIVE",
      roleId: { in: roleIdsWithManage.map((r) => r.id) },
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
  });
}

/** Mesma contagem de `countActiveUsersManagers`, mas ignorando um CARGO
 * específico ao decidir quem ainda concede `users:manage` — usado por
 * `updateRole()` (Épico 12) para checar, ANTES de salvar, se editar/desativar
 * este cargo deixaria o sistema sem nenhum administrador ativo, mesmo que o
 * cargo em edição não seja literalmente chamado "Administrador" (cargo
 * customizado com essa permissão conta igual). */
export async function countActiveUsersManagersExcludingRole(
  excludeRoleId: number,
): Promise<number> {
  const roleIdsWithManage = await prisma.role.findMany({
    where: {
      isActive: true,
      id: { not: excludeRoleId },
      permissions: {
        some: {
          permission: { resource: "users", action: "MANAGE" },
        },
      },
    },
    select: { id: true },
  });
  if (roleIdsWithManage.length === 0) return 0;

  return prisma.user.count({
    where: {
      status: "ACTIVE",
      roleId: { in: roleIdsWithManage.map((r) => r.id) },
    },
  });
}
