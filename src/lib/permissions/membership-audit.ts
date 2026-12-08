/**
 * Hotfix PR 1A — conferência de integridade do RBAC por vínculo, para rodar
 * antes e depois do backfill (script `backfill-rbac-vinculos`) e antes do
 * PR 1B.
 *
 * Compara PERMISSÕES EFETIVAS, não só contagem de linhas:
 * - "hoje" (PR 1A): por pessoa — cargo global (`User.roleId`), overrides que
 *   a leitura de hoje enxerga (`isVisibleOverride`) e o atalho de
 *   administrador (`User.role = ADMIN`);
 * - "por vínculo" (o que o PR 1B lerá): por vínculo ativo em `ACTIVE` —
 *   cargo do vínculo, overrides ligados a ele e `legacyRole = ADMIN`. Vínculo
 *   `PENDING`/`REVIEW` não concede nada.
 * Escalada = o vínculo concederia algo que a pessoa não tem hoje (permissão
 * nova, escopo mais largo ou administrador). Escalada reprova a conferência;
 * redução é deliberada (restringe até revisão) e só é contada.
 *
 * Só ids, códigos e contagens: nunca nome, e-mail ou dado de cliente.
 */

import { Prisma, type PrismaClient } from "@prisma/client";
import { PERMISSION_SCOPES } from "./catalog";
import {
  computeEffectivePermissions,
  type EffectivePermissionSet,
} from "./engine";
import type { MembershipBackfillScope } from "./membership-backfill";
import { isVisibleOverride } from "./membership-rbac";

/** Máximo de ids listados por achado (o resto só entra na contagem). */
const MAX_IDS = 50;

type StatusCounts = { PENDING: number; ACTIVE: number; REVIEW: number };

export interface MembershipRbacAudit {
  memberships: { active: StatusCounts; inactive: StatusCounts };
  /** Overrides por situação do vínculo e efeito. */
  overrides: Record<
    "activeMembership" | "inactiveMembership" | "unattached" | "detached",
    { ALLOW: number; DENY: number }
  >;
  crossTenant: {
    /** Vínculo com cargo, departamento principal ou gestor de outro escritório. */
    role: number;
    primaryDepartment: number;
    manager: number;
    /** Departamento adicional de escritório onde a pessoa não tem vínculo ativo. */
    additionalDepartmentWithoutMembership: number;
  };
  /** Override ligado a vínculo de OUTRA pessoa. */
  overrideOutsideMembership: number;
  /** Override legado (sem vínculo, não desvinculado) de quem já tem vínculo `ACTIVE`. */
  orphanOverrides: number;
  admin: {
    /** Vínculo `ADMIN` de quem hoje não é administrador: escalada. */
    membershipAdminWithoutGlobal: number;
    /** Administrador hoje sem vínculo ativo `ADMIN` em lugar nenhum. */
    globalAdminWithoutMembership: number;
  };
  effective: {
    /** Vínculos ativos comparados (todos os status). */
    compared: number;
    /** Vínculos que concederiam algo além do que a pessoa tem hoje. */
    escalations: number;
    escalationMembershipIds: string[];
    /** Vínculos que concederiam menos do que hoje (restrição deliberada). */
    reductions: number;
    /** Pessoas com acesso hoje e nenhuma permissão por vínculo. */
    usersLosingAllAccess: number;
    usersLosingAllAccessIds: number[];
  };
  ok: boolean;
}

const scopeRank = (scope: string) =>
  (PERMISSION_SCOPES as readonly string[]).indexOf(scope);

/** `extra` concede algo que `base` não concede? E concede menos? */
function compareSets(
  base: { admin: boolean; set: EffectivePermissionSet },
  extra: { admin: boolean; set: EffectivePermissionSet },
): { wider: boolean; narrower: boolean } {
  if (base.admin) return { wider: false, narrower: !extra.admin };
  if (extra.admin) return { wider: true, narrower: false };
  let wider = false;
  let narrower = false;
  for (const [key, grant] of extra.set) {
    const now = base.set.get(key);
    if (!now || scopeRank(grant.scope) > scopeRank(now.scope)) wider = true;
  }
  for (const [key, grant] of base.set) {
    const then = extra.set.get(key);
    if (!then || scopeRank(then.scope) < scopeRank(grant.scope)) {
      narrower = true;
    }
  }
  return { wider, narrower };
}

const count = (rows: { n: bigint }[]) => Number(rows[0]?.n ?? 0);

export async function auditMembershipRbac(
  db: PrismaClient,
  scope: MembershipBackfillScope = {},
): Promise<MembershipRbacAudit> {
  const ids = scope.tenantIds ? [...scope.tenantIds] : null;
  const tenantFilter = ids ? { tenantId: { in: ids } } : {};
  const inScope = ids
    ? Prisma.sql`AND m."tenantId" IN (${Prisma.join(ids)})`
    : Prisma.empty;

  const memberships = await db.tenantMembership.findMany({
    where: tenantFilter,
    select: {
      id: true,
      tenantId: true,
      userId: true,
      active: true,
      rbacStatus: true,
      legacyRole: true,
      roleId: true,
    },
  });
  const userIds = [...new Set(memberships.map((m) => m.userId))];
  const [users, overrides] = await Promise.all([
    db.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, role: true, roleId: true },
    }),
    db.userPermissionOverride.findMany({
      where: { userId: { in: userIds } },
      select: {
        userId: true,
        membershipId: true,
        detachedAt: true,
        effect: true,
        scope: true,
        membership: { select: { active: true } },
        permission: { select: { resource: true, action: true } },
      },
    }),
  ]);
  const roleIds = [
    ...new Set(
      [
        ...users.map((u) => u.roleId),
        ...memberships.map((m) => m.roleId),
      ].filter((id): id is number => id !== null),
    ),
  ];
  const grants = await db.rolePermission.findMany({
    where: { roleId: { in: roleIds }, role: { isActive: true } },
    select: {
      roleId: true,
      scope: true,
      permission: { select: { resource: true, action: true } },
    },
  });
  const grantsByRole = new Map<number, typeof grants>();
  for (const g of grants) {
    grantsByRole.set(g.roleId, [...(grantsByRole.get(g.roleId) ?? []), g]);
  }
  const template = (roleId: number | null) =>
    (roleId === null ? [] : (grantsByRole.get(roleId) ?? [])).map((g) => ({
      resource: g.permission.resource,
      action: g.permission.action,
      scope: g.scope,
    }));
  const asRaw = (o: (typeof overrides)[number]) => ({
    resource: o.permission.resource,
    action: o.permission.action,
    effect: o.effect as "ALLOW" | "DENY",
    scope: o.scope,
  });

  // --- vínculos por situação
  const zero = (): StatusCounts => ({ PENDING: 0, ACTIVE: 0, REVIEW: 0 });
  const membershipCounts = { active: zero(), inactive: zero() };
  for (const m of memberships) {
    const bucket = m.active
      ? membershipCounts.active
      : membershipCounts.inactive;
    const status = m.rbacStatus as keyof StatusCounts;
    if (status in bucket) bucket[status] += 1;
  }

  // --- overrides por situação
  const overrideCounts: MembershipRbacAudit["overrides"] = {
    activeMembership: { ALLOW: 0, DENY: 0 },
    inactiveMembership: { ALLOW: 0, DENY: 0 },
    unattached: { ALLOW: 0, DENY: 0 },
    detached: { ALLOW: 0, DENY: 0 },
  };
  for (const o of overrides) {
    const bucket =
      o.detachedAt !== null
        ? "detached"
        : o.membershipId === null
          ? "unattached"
          : o.membership?.active
            ? "activeMembership"
            : "inactiveMembership";
    const effect = o.effect === "DENY" ? "DENY" : "ALLOW";
    overrideCounts[bucket][effect] += 1;
  }

  // --- permissões efetivas: hoje (por pessoa) × por vínculo
  const userById = new Map(users.map((u) => [u.id, u]));
  const overridesByUser = new Map<number, typeof overrides>();
  for (const o of overrides) {
    overridesByUser.set(o.userId, [
      ...(overridesByUser.get(o.userId) ?? []),
      o,
    ]);
  }
  const today = new Map<
    number,
    { admin: boolean; set: EffectivePermissionSet }
  >();
  for (const u of users) {
    const visible = (overridesByUser.get(u.id) ?? []).filter((o) =>
      isVisibleOverride({
        effect: o.effect,
        detachedAt: o.detachedAt,
        membershipId: o.membershipId,
        membershipActive: o.membership?.active ?? null,
      }),
    );
    today.set(u.id, {
      admin: u.role === "ADMIN",
      set: computeEffectivePermissions(template(u.roleId), visible.map(asRaw)),
    });
  }

  const escalationIds: string[] = [];
  let escalations = 0;
  let reductions = 0;
  let compared = 0;
  const grantsSomething = new Set<number>();
  const hadAccess = new Set<number>();
  for (const m of memberships.filter((x) => x.active)) {
    const now = today.get(m.userId);
    if (!now) continue;
    compared += 1;
    if (now.admin || now.set.size > 0) hadAccess.add(m.userId);
    const granted = m.rbacStatus === "ACTIVE";
    const own = granted
      ? (overridesByUser.get(m.userId) ?? []).filter(
          (o) => o.membershipId === m.id,
        )
      : [];
    const perMembership = {
      admin: granted && m.legacyRole === "ADMIN",
      set: granted
        ? computeEffectivePermissions(template(m.roleId), own.map(asRaw))
        : (new Map() as EffectivePermissionSet),
    };
    if (perMembership.admin || perMembership.set.size > 0) {
      grantsSomething.add(m.userId);
    }
    const { wider, narrower } = compareSets(now, perMembership);
    if (wider) {
      escalations += 1;
      if (escalationIds.length < MAX_IDS) escalationIds.push(m.id);
    }
    if (narrower) reductions += 1;
  }
  const losing = [...hadAccess].filter((id) => !grantsSomething.has(id));

  // --- admin
  const activeAdminMembership = new Set(
    memberships
      .filter(
        (m) =>
          m.active && m.rbacStatus === "ACTIVE" && m.legacyRole === "ADMIN",
      )
      .map((m) => m.userId),
  );
  const membershipAdminWithoutGlobal = memberships.filter(
    (m) =>
      m.active &&
      m.rbacStatus === "ACTIVE" &&
      m.legacyRole === "ADMIN" &&
      userById.get(m.userId)?.role !== "ADMIN",
  ).length;
  const globalAdminWithoutMembership = users.filter(
    (u) =>
      u.role === "ADMIN" &&
      memberships.some((m) => m.userId === u.id && m.active) &&
      !activeAdminMembership.has(u.id),
  ).length;

  // --- referências cruzadas (SQL)
  const [crossRole, crossDept, crossManager, crossAdditional, stray, orphan] =
    await Promise.all([
      db.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM "TenantMembership" m
        JOIN "Role" r ON r."id" = m."roleId"
        WHERE r."tenantId" IS DISTINCT FROM m."tenantId" ${inScope}`,
      db.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM "TenantMembership" m
        JOIN "Department" d ON d."id" = m."primaryDepartmentId"
        WHERE d."tenantId" IS DISTINCT FROM m."tenantId" ${inScope}`,
      db.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM "TenantMembership" m
        WHERE m."managerUserId" IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM "TenantMembership" g
          WHERE g."userId" = m."managerUserId" AND g."tenantId" = m."tenantId"
            AND g."active") ${inScope}`,
      db.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM "UserDepartment" ud
        JOIN "Department" d ON d."id" = ud."departmentId"
        WHERE NOT EXISTS (
          SELECT 1 FROM "TenantMembership" m
          WHERE m."userId" = ud."userId" AND m."tenantId" = d."tenantId"
            AND m."active")
          AND EXISTS (
          SELECT 1 FROM "TenantMembership" m
          WHERE m."userId" = ud."userId" ${inScope})`,
      db.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM "UserPermissionOverride" o
        JOIN "TenantMembership" m ON m."id" = o."membershipId"
        WHERE m."userId" <> o."userId" ${inScope}`,
      db.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM "UserPermissionOverride" o
        WHERE o."membershipId" IS NULL AND o."detachedAt" IS NULL
          AND EXISTS (
          SELECT 1 FROM "TenantMembership" m
          WHERE m."userId" = o."userId" AND m."rbacStatus" = 'ACTIVE' ${inScope})`,
    ]);

  const report: Omit<MembershipRbacAudit, "ok"> = {
    memberships: membershipCounts,
    overrides: overrideCounts,
    crossTenant: {
      role: count(crossRole),
      primaryDepartment: count(crossDept),
      manager: count(crossManager),
      additionalDepartmentWithoutMembership: count(crossAdditional),
    },
    overrideOutsideMembership: count(stray),
    orphanOverrides: count(orphan),
    admin: { membershipAdminWithoutGlobal, globalAdminWithoutMembership },
    effective: {
      compared,
      escalations,
      escalationMembershipIds: escalationIds,
      reductions,
      usersLosingAllAccess: losing.length,
      usersLosingAllAccessIds: losing.slice(0, MAX_IDS),
    },
  };
  return {
    ...report,
    ok:
      report.memberships.active.PENDING === 0 &&
      report.memberships.inactive.PENDING === 0 &&
      report.crossTenant.role === 0 &&
      report.crossTenant.primaryDepartment === 0 &&
      report.crossTenant.manager === 0 &&
      report.overrideOutsideMembership === 0 &&
      report.orphanOverrides === 0 &&
      report.admin.membershipAdminWithoutGlobal === 0 &&
      report.effective.escalations === 0,
  };
}
