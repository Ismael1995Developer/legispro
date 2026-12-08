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
import type { ScopeContext } from "./scope-filters";
import { EFFECTIVE_OVERRIDE_WHERE } from "./membership-rbac";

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
      where: { userId, ...EFFECTIVE_OVERRIDE_WHERE },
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

/** A5.1A: departamentos do usuário (principal e adicionais). */
export async function getUserDepartmentIds(userId: number): Promise<number[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      primaryDepartmentId: true,
      additionalDepartments: { select: { departmentId: true } },
    },
  });
  return [
    ...new Set([
      ...(user?.primaryDepartmentId ? [user.primaryDepartmentId] : []),
      ...(user?.additionalDepartments.map((d) => d.departmentId) ?? []),
    ]),
  ];
}

/** Profundidade máxima da hierarquia percorrida (protege contra ciclo). */
const MAX_HIERARCHY_DEPTH = 10;

/**
 * A5.1A — escopo SUBORDINATES: o usuário e todos abaixo dele pela cadeia
 * `User.managerId` (diretos e indiretos), só contas não desativadas. Ciclo
 * ou cadeia longa param em `MAX_HIERARCHY_DEPTH`. Os registros continuam
 * filtrados por escritório na consulta de quem chama.
 */
export async function getSubordinateIds(userId: number): Promise<number[]> {
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    WITH RECURSIVE team AS (
      SELECT u."id", 0 AS depth FROM "User" u WHERE u."managerId" = ${userId}
      UNION
      SELECT u."id", t.depth + 1 FROM "User" u
        JOIN team t ON u."managerId" = t."id"
      WHERE t.depth < ${MAX_HIERARCHY_DEPTH}
    )
    SELECT DISTINCT t."id" FROM team t JOIN "User" u ON u."id" = t."id"
    WHERE u."status" NOT IN ('INACTIVE', 'SUSPENDED')`;
  return [...new Set([userId, ...rows.map((r) => r.id)])];
}

/**
 * Contexto de escopo completo para `scope` — um só lugar para montar o que
 * os filtros de `scope-filters.ts` precisam. Só busca o que o escopo usa.
 */
export async function scopeContextFor(
  userId: number,
  scope: string,
): Promise<ScopeContext> {
  if (scope === "DEPARTMENT") {
    const [departmentPeerIds, departmentIds] = await Promise.all([
      getDepartmentPeerIds(userId),
      getUserDepartmentIds(userId),
    ]);
    return { userId, departmentPeerIds, departmentIds };
  }
  if (scope === "SUBORDINATES") {
    return {
      userId,
      departmentPeerIds: [],
      subordinateIds: await getSubordinateIds(userId),
    };
  }
  return { userId, departmentPeerIds: [] };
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

/**
 * BUG-011: conta quantos usuários ATIVOS têm `resource:action` de fato —
 * considerando OVERRIDES individuais (ALLOW/DENY), não só o template do
 * cargo. Reimplementa em lote a MESMA regra de precedência do motor de
 * permissões (`engine.ts`: override, quando existe, sempre vence o
 * template) em vez de um `prisma.user.count` que só olhava o cargo — esse
 * count antigo contava como "gestor" quem tinha DENY pessoal (falso
 * positivo, o perigoso: podia deixar remover o último gestor de verdade
 * pensando que sobrava um) e deixava de contar quem tinha ALLOW pessoal
 * sem o cargo conceder (falso negativo).
 *
 * `roleIdsGranting` já vem filtrado por quem concede a permissão (e por
 * `isActive`/exclusões de cargo) — mantém a decisão de QUAIS cargos contam
 * fora desta função, que só aplica a regra de override por cima.
 */
async function countActiveUsersWithEffectivePermission(
  resource: string,
  action: string,
  roleIdsGranting: number[],
  tenantId: string,
  excludeUserId?: number,
): Promise<number> {
  const users = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      tenantMemberships: { some: { tenantId, active: true } },
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
    select: { id: true, roleId: true },
  });
  if (users.length === 0) return 0;

  const roleGrantSet = new Set(roleIdsGranting);
  const overrides = await prisma.userPermissionOverride.findMany({
    where: {
      userId: { in: users.map((u) => u.id) },
      permission: { resource, action },
      ...EFFECTIVE_OVERRIDE_WHERE,
    },
    select: { userId: true, effect: true },
  });
  const overrideByUserId = new Map(overrides.map((o) => [o.userId, o.effect]));

  let count = 0;
  for (const u of users) {
    const effect = overrideByUserId.get(u.id);
    const hasViaRole = u.roleId != null && roleGrantSet.has(u.roleId);
    // Override (quando existe) sempre vence o template — mesma regra de
    // engine.ts: DENY sempre remove, ALLOW sempre concede.
    const grants = effect ? effect === "ALLOW" : hasViaRole;
    if (grants) count++;
  }
  return count;
}

async function roleIdsGrantingUsersManage(
  tenantId: string,
  excludeRoleId?: number,
): Promise<number[]> {
  const roles = await prisma.role.findMany({
    where: {
      tenantId,
      isActive: true,
      ...(excludeRoleId ? { id: { not: excludeRoleId } } : {}),
      permissions: {
        some: { permission: { resource: "users", action: "MANAGE" } },
      },
    },
    select: { id: true },
  });
  return roles.map((r) => r.id);
}

/** Último administrador ativo — usado tanto pela proteção de auto-remoção
 * quanto para impedir o sistema de ficar sem ninguém que gerencie usuários.
 * "Admin" aqui é definido por PERMISSÃO efetiva (`users:manage`), não pelo
 * nome do cargo nem só pelo template — um cargo customizado com essa
 * permissão também conta, e um override individual pode alterar o
 * resultado para mais ou para menos (BUG-011). */
export async function countActiveUsersManagers(
  tenantId: string,
  excludeUserId?: number,
): Promise<number> {
  const roleIdsWithManage = await roleIdsGrantingUsersManage(tenantId);
  return countActiveUsersWithEffectivePermission(
    "users",
    "MANAGE",
    roleIdsWithManage,
    tenantId,
    excludeUserId,
  );
}

/** Mesma contagem de `countActiveUsersManagers`, mas ignorando um CARGO
 * específico ao decidir quem ainda concede `users:manage` — usado por
 * `updateRole()` (Épico 12) para checar, ANTES de salvar, se editar/desativar
 * este cargo deixaria o sistema sem nenhum administrador ativo, mesmo que o
 * cargo em edição não seja literalmente chamado "Administrador" (cargo
 * customizado com essa permissão conta igual). Overrides pessoais continuam
 * contando normalmente (BUG-011) — só o TEMPLATE do cargo em edição é
 * ignorado. */
export async function countActiveUsersManagersExcludingRole(
  tenantId: string,
  excludeRoleId: number,
): Promise<number> {
  const roleIdsWithManage = await roleIdsGrantingUsersManage(
    tenantId,
    excludeRoleId,
  );
  return countActiveUsersWithEffectivePermission(
    "users",
    "MANAGE",
    roleIdsWithManage,
    tenantId,
  );
}
