/**
 * Acesso a banco para o sistema de permissões — sempre busca fresco
 * (nenhum cache: `getCurrentUser()` já faz lookup por requisição, e mudança
 * crítica de permissão precisa refletir imediatamente — Épico 62/63).
 *
 * PR 1B — RBAC por escritório: tudo aqui é calculado a partir do VÍNCULO
 * (`TenantMembership`) da pessoa no escritório informado. Cargo, papel legado,
 * overrides, departamento principal e gestor do `User` global não entram em
 * nenhuma decisão. Sem vínculo ativo, ou com vínculo `PENDING`/`REVIEW`, não
 * há permissão nenhuma (falha fechada). Regras em
 * docs/legispro/RBAC_POR_ESCRITORIO.md.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  can,
  computeEffectivePermissions,
  type EffectiveGrant,
  type EffectivePermissionSet,
} from "./engine";
import type { PermissionScope } from "./catalog";
import type { ScopeContext } from "./scope-filters";
import { effectiveLegacyRole, type LegacyRole } from "./membership-rbac";
import { HUMAN_ONLY, isAgentGrantAllowed, isAgentKind } from "./agent-policy";

/** O RBAC de uma pessoa num escritório, já validado contra o escritório. */
export interface MembershipAuthz {
  membershipId: string;
  tenantId: string;
  rbacStatus: string;
  /** Papel legado que vale AQUI (`AUTHOR` fora de vínculo `ACTIVE`). */
  legacyRole: LegacyRole;
  /** Cargo do vínculo, só se for deste escritório e o vínculo `ACTIVE`. */
  roleId: number | null;
  /** Nome do cargo, só se o cargo também estiver ativo. */
  jobRoleName: string | null;
  primaryDepartmentId: number | null;
  primaryDepartmentName: string | null;
  managerUserId: number | null;
  /** Conta de agente de IA: sem cargo nem `ADMIN`, e as permissões passam
   * pelo teto de `agent-policy.ts`. */
  isAgent: boolean;
}

export const membershipAuthzSelect = {
  id: true,
  tenantId: true,
  rbacStatus: true,
  legacyRole: true,
  roleId: true,
  jobRole: { select: { tenantId: true, isActive: true, name: true } },
  primaryDepartmentId: true,
  primaryDepartment: { select: { tenantId: true, name: true } },
  managerUserId: true,
  user: { select: { kind: true } },
} satisfies Prisma.TenantMembershipSelect;

export type MembershipAuthzRow = Prisma.TenantMembershipGetPayload<{
  select: typeof membershipAuthzSelect;
}>;

/**
 * Converte a linha do vínculo no RBAC efetivo. Tudo o que não pertence ao
 * escritório do vínculo é descartado (cargo ou departamento de outro
 * escritório nunca valem, mesmo que um dado legado aponte para eles). Agente
 * de IA nunca tem cargo, papel privilegiado nem gestor, mesmo que o vínculo
 * gravado diga o contrário (segunda barreira, além do banco).
 */
export function toMembershipAuthz(row: MembershipAuthzRow): MembershipAuthz {
  const granted = row.rbacStatus === "ACTIVE";
  const isAgent = isAgentKind(row.user.kind);
  const roleValid =
    granted &&
    !isAgent &&
    row.roleId !== null &&
    row.jobRole?.tenantId === row.tenantId;
  const departmentValid =
    granted &&
    row.primaryDepartmentId !== null &&
    row.primaryDepartment?.tenantId === row.tenantId;
  return {
    membershipId: row.id,
    tenantId: row.tenantId,
    rbacStatus: row.rbacStatus,
    legacyRole: isAgent ? "AUTHOR" : effectiveLegacyRole(row),
    roleId: roleValid ? row.roleId : null,
    jobRoleName:
      roleValid && row.jobRole?.isActive ? (row.jobRole.name ?? null) : null,
    primaryDepartmentId: departmentValid ? row.primaryDepartmentId : null,
    primaryDepartmentName: departmentValid
      ? (row.primaryDepartment?.name ?? null)
      : null,
    managerUserId: granted && !isAgent ? row.managerUserId : null,
    isAgent,
  };
}

/**
 * RBAC da pessoa no escritório; `null` sem vínculo ativo nele ou com o
 * escritório fora de `ACTIVE` (suspenso ou cancelado). PR 1C: o filtro do
 * status fica aqui, na fonte de todas as permissões efetivas, e não só na
 * sessão (`getCurrentUser`), para valer também em quem calcula fora dela.
 */
export async function loadMembershipAuthz(
  userId: number,
  tenantId: string | null,
): Promise<MembershipAuthz | null> {
  if (!tenantId) return null;
  const row = await prisma.tenantMembership.findFirst({
    where: { userId, tenantId, active: true, tenant: { status: "ACTIVE" } },
    select: membershipAuthzSelect,
  });
  return row ? toMembershipAuthz(row) : null;
}

/** Permissões do vínculo: template do cargo + overrides DESTE vínculo. */
async function permissionsForMembership(
  authz: MembershipAuthz | null,
): Promise<EffectivePermissionSet> {
  if (!authz || authz.rbacStatus !== "ACTIVE") return new Map();
  const [roleGrants, overrides] = await Promise.all([
    authz.roleId
      ? prisma.rolePermission.findMany({
          where: {
            roleId: authz.roleId,
            role: { isActive: true, tenantId: authz.tenantId },
          },
          select: {
            scope: true,
            permission: { select: { resource: true, action: true } },
          },
        })
      : Promise.resolve([]),
    prisma.userPermissionOverride.findMany({
      where: { membershipId: authz.membershipId },
      select: {
        effect: true,
        scope: true,
        permission: { select: { resource: true, action: true } },
      },
    }),
  ]);

  const effective = computeEffectivePermissions(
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
  if (!authz.isAgent) return effective;
  return new Map(
    [...effective].filter(([key, grant]) => {
      const [resource, action] = key.split(":");
      return isAgentGrantAllowed(resource, action, grant.scope);
    }),
  );
}

/**
 * Permissões efetivas de uma pessoa NUM escritório (template do cargo do
 * vínculo + overrides do vínculo). `tenantId` nulo, sem vínculo ativo ou
 * vínculo fora de `ACTIVE` → conjunto vazio. Não inclui o atalho de `ADMIN`:
 * use `tenantGrant` quando a decisão também depende dele.
 */
export async function getEffectivePermissions(
  userId: number,
  tenantId: string | null,
): Promise<EffectivePermissionSet> {
  return permissionsForMembership(await loadMembershipAuthz(userId, tenantId));
}

/** RBAC completo da pessoa no escritório: vínculo + permissões. */
export interface TenantAuthorization {
  membership: MembershipAuthz | null;
  permissions: EffectivePermissionSet;
}

export async function getTenantAuthorization(
  userId: number,
  tenantId: string | null,
): Promise<TenantAuthorization> {
  const membership = await loadMembershipAuthz(userId, tenantId);
  return {
    membership,
    permissions: await permissionsForMembership(membership),
  };
}

const ADMIN_GRANT: EffectiveGrant = { scope: "ALL", isOverride: false };

/** Concessão a partir de um RBAC já carregado: `ADMIN` DO VÍNCULO = `ALL`. */
export function grantFrom(
  authz: TenantAuthorization,
  resource: string,
  action: string,
): EffectiveGrant | null {
  if (authz.membership?.legacyRole === "ADMIN") return ADMIN_GRANT;
  return can(authz.permissions, resource, action);
}

/**
 * `resource:action` de uma pessoa num escritório, com o atalho de `ADMIN` do
 * vínculo (nunca o `User.role` global). Para decidir sobre OUTRA pessoa
 * (notificação, responsável elegível, distribuição).
 */
export async function tenantGrant(
  userId: number,
  tenantId: string | null,
  resource: string,
  action: string,
): Promise<EffectiveGrant | null> {
  return grantFrom(
    await getTenantAuthorization(userId, tenantId),
    resource,
    action,
  );
}

/** `resource:action` a partir de um vínculo já carregado (listas de pessoas
 * do escritório, sem reler o vínculo de cada uma). */
export async function membershipGrant(
  membership: MembershipAuthz | null,
  resource: string,
  action: string,
): Promise<EffectiveGrant | null> {
  if (!membership) return null;
  if (membership.legacyRole === "ADMIN") return ADMIN_GRANT;
  return can(await permissionsForMembership(membership), resource, action);
}

/** Quem age, já com o escritório ativo resolvido (`CurrentUser` serve). */
export interface TenantActor {
  id: number;
  /** Papel legado no escritório ativo (`CurrentUser.role`). */
  role: string;
  /** Escritório ativo; `null` = nenhum (nenhuma permissão). */
  tenantId: string | null;
}

/** Permissões de quem age, no escritório ativo dele. */
export function actorPermissions(
  actor: TenantActor,
): Promise<EffectivePermissionSet> {
  return getEffectivePermissions(actor.id, actor.tenantId);
}

/** Escopo de `resource:action` de quem age (`ADMIN` = `ALL`); `null` = negado. */
export async function actorScope(
  actor: TenantActor,
  resource: string,
  action: string,
): Promise<PermissionScope | null> {
  if (!actor.tenantId) return null;
  if (actor.role === "ADMIN") return "ALL";
  return can(await actorPermissions(actor), resource, action)?.scope ?? null;
}

/**
 * A5.1A: departamentos da pessoa NESTE escritório — o principal do vínculo e
 * os adicionais cujo departamento é deste escritório. Vínculo fora de
 * `ACTIVE` não tem departamento.
 */
export async function getUserDepartmentIds(
  userId: number,
  tenantId: string | null,
): Promise<number[]> {
  const authz = await loadMembershipAuthz(userId, tenantId);
  if (!authz || authz.rbacStatus !== "ACTIVE") return [];
  const extra = await prisma.userDepartment.findMany({
    where: { userId, department: { tenantId: authz.tenantId } },
    select: { departmentId: true },
  });
  return [
    ...new Set([
      ...(authz.primaryDepartmentId ? [authz.primaryDepartmentId] : []),
      ...extra.map((d) => d.departmentId),
    ]),
  ];
}

/** Profundidade máxima da hierarquia percorrida (protege contra ciclo). */
const MAX_HIERARCHY_DEPTH = 10;

/**
 * A5.1A — escopo SUBORDINATES: a pessoa e todos abaixo dela pela cadeia de
 * gestor DO ESCRITÓRIO (`TenantMembership.managerUserId`), diretos e
 * indiretos, só contas não desativadas. O gestor que a pessoa tem em outro
 * escritório não conta aqui. Ciclo ou cadeia longa param em
 * `MAX_HIERARCHY_DEPTH`.
 */
export async function getSubordinateIds(
  userId: number,
  tenantId: string | null,
): Promise<number[]> {
  const authz = await loadMembershipAuthz(userId, tenantId);
  if (!authz || authz.rbacStatus !== "ACTIVE") return [userId];
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    WITH RECURSIVE team AS (
      SELECT m."userId", 0 AS depth FROM "TenantMembership" m
      WHERE m."tenantId" = ${authz.tenantId} AND m."managerUserId" = ${userId}
        AND m."active" AND m."rbacStatus" = 'ACTIVE'
      UNION
      SELECT m."userId", t.depth + 1 FROM "TenantMembership" m
        JOIN team t ON m."managerUserId" = t."userId"
      WHERE m."tenantId" = ${authz.tenantId}
        AND m."active" AND m."rbacStatus" = 'ACTIVE'
        AND t.depth < ${MAX_HIERARCHY_DEPTH}
    )
    SELECT DISTINCT t."userId" AS "id" FROM team t JOIN "User" u ON u."id" = t."userId"
    WHERE u."status" NOT IN ('INACTIVE', 'SUSPENDED')`;
  return [...new Set([userId, ...rows.map((r) => r.id)])];
}

/**
 * Contexto de escopo completo para `scope`, no escritório informado — um só
 * lugar para montar o que os filtros de `scope-filters.ts` precisam. Só
 * busca o que o escopo usa.
 */
export async function scopeContextFor(
  userId: number,
  scope: string,
  tenantId: string | null,
): Promise<ScopeContext> {
  if (scope === "DEPARTMENT") {
    const [departmentPeerIds, departmentIds] = await Promise.all([
      getDepartmentPeerIds(userId, tenantId),
      getUserDepartmentIds(userId, tenantId),
    ]);
    return { userId, departmentPeerIds, departmentIds };
  }
  if (scope === "SUBORDINATES") {
    return {
      userId,
      departmentPeerIds: [],
      subordinateIds: await getSubordinateIds(userId, tenantId),
    };
  }
  return { userId, departmentPeerIds: [] };
}

/**
 * IDs de quem divide algum departamento DESTE escritório com a pessoa
 * (principal pelo vínculo OU adicional) — base do escopo DEPARTMENT. Inclui
 * a própria pessoa.
 */
export async function getDepartmentPeerIds(
  userId: number,
  tenantId: string | null,
): Promise<number[]> {
  const departmentIds = await getUserDepartmentIds(userId, tenantId);
  if (departmentIds.length === 0 || !tenantId) return [userId];

  // Só conta quem tem vínculo ativo e `ACTIVE` aqui: o departamento gravado
  // num vínculo em revisão, ou o adicional de quem saiu do escritório, não
  // amplia o escopo dos colegas.
  const grantedHere = { tenantId, active: true, rbacStatus: "ACTIVE" };
  const [primary, additional] = await Promise.all([
    prisma.tenantMembership.findMany({
      where: { ...grantedHere, primaryDepartmentId: { in: departmentIds } },
      select: { userId: true },
    }),
    // Os departamentos já são deste escritório (vieram filtrados acima).
    prisma.userDepartment.findMany({
      where: {
        departmentId: { in: departmentIds },
        user: { tenantMemberships: { some: grantedHere } },
      },
      select: { userId: true },
    }),
  ]);
  const ids = new Set([...primary, ...additional].map((p) => p.userId));
  ids.add(userId);
  return Array.from(ids);
}

/**
 * BUG-011: conta quantas pessoas ATIVAS no escritório têm `resource:action`
 * de fato — considerando OVERRIDES do vínculo (ALLOW/DENY), não só o
 * template do cargo. Mesma regra de precedência do motor (`engine.ts`:
 * override, quando existe, sempre vence o template).
 *
 * PR 1B: cargo e overrides vêm do vínculo deste escritório; vínculo fora de
 * `ACTIVE` não conta (não tem permissão nenhuma).
 */
async function countActiveUsersWithEffectivePermission(
  resource: string,
  action: string,
  roleIdsGranting: number[],
  tenantId: string,
  excludeUserId?: number,
): Promise<number> {
  const members = await prisma.tenantMembership.findMany({
    where: {
      tenantId,
      active: true,
      rbacStatus: "ACTIVE",
      user: { ...HUMAN_ONLY, status: "ACTIVE" },
      ...(excludeUserId ? { userId: { not: excludeUserId } } : {}),
    },
    select: { id: true, roleId: true },
  });
  if (members.length === 0) return 0;

  const roleGrantSet = new Set(roleIdsGranting);
  const overrides = await prisma.userPermissionOverride.findMany({
    where: {
      membershipId: { in: members.map((m) => m.id) },
      permission: { resource, action },
    },
    select: { membershipId: true, effect: true },
  });
  const overrideByMembership = new Map(
    overrides.map((o) => [o.membershipId, o.effect]),
  );

  let count = 0;
  for (const m of members) {
    const effect = overrideByMembership.get(m.id);
    const hasViaRole = m.roleId != null && roleGrantSet.has(m.roleId);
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
