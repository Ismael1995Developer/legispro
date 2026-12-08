/**
 * PR 1A — backfill idempotente do RBAC por vínculo (`TenantMembership`).
 * Regras de decisão: `decideMembershipRbac` em `membership-rbac.ts`; plano e
 * ordem de deploy: docs/legispro/RBAC_POR_ESCRITORIO.md.
 *
 * - Só toca vínculo `PENDING`. Repetir não muda nada; um vínculo que a
 *   aplicação já gravou (escrita dupla → `ACTIVE`) nunca é sobrescrito, nem
 *   se a gravação acontecer entre o plano e a aplicação (o `UPDATE` confere
 *   `PENDING` de novo).
 * - Overrides sem vínculo passam para o vínculo `ACTIVE` decidido; nunca
 *   para mais de um.
 * - O relatório tem só ids e códigos — nunca nome, e-mail ou dado de cliente.
 */

import { Prisma, type PrismaClient } from "@prisma/client";
import {
  decideMembershipRbac,
  type MembershipBackfillDecision,
} from "./membership-rbac";

/** Recorte opcional por escritório (script com `--escritorio=`, testes). */
export interface MembershipBackfillScope {
  tenantIds?: readonly string[];
}

export interface MembershipBackfillPlan extends MembershipBackfillDecision {
  membershipId: string;
  tenantId: string;
  userId: number;
}

/** Decide todos os vínculos `PENDING` (não grava nada). */
export async function planMembershipRbacBackfill(
  db: PrismaClient,
  scope: MembershipBackfillScope = {},
): Promise<MembershipBackfillPlan[]> {
  const pending = await db.tenantMembership.findMany({
    where: {
      rbacStatus: "PENDING",
      ...(scope.tenantIds ? { tenantId: { in: [...scope.tenantIds] } } : {}),
    },
    select: { id: true, tenantId: true, userId: true, active: true },
    orderBy: { createdAt: "asc" },
  });
  if (pending.length === 0) return [];

  const userIds = [...new Set(pending.map((m) => m.userId))];
  const users = await db.user.findMany({
    where: { id: { in: userIds } },
    select: {
      id: true,
      role: true,
      roleId: true,
      managerId: true,
      primaryDepartmentId: true,
      jobRole: { select: { tenantId: true, name: true } },
      primaryDepartment: { select: { tenantId: true } },
      tenantMemberships: {
        where: { active: true },
        select: { tenantId: true },
      },
    },
  });
  const userById = new Map(users.map((u) => [u.id, u]));

  // Gestores: em quais escritórios cada um tem vínculo ativo.
  const managerIds = [
    ...new Set(
      users.map((u) => u.managerId).filter((id): id is number => id !== null),
    ),
  ];
  const managerMemberships = managerIds.length
    ? await db.tenantMembership.findMany({
        where: { userId: { in: managerIds }, active: true },
        select: { userId: true, tenantId: true },
      })
    : [];
  const managerTenants = new Set(
    managerMemberships.map((m) => `${m.userId}:${m.tenantId}`),
  );

  return pending.flatMap((membership) => {
    const user = userById.get(membership.userId);
    if (!user) return [];
    const decision = decideMembershipRbac({
      membership: { tenantId: membership.tenantId, active: membership.active },
      user: {
        role: user.role,
        roleId: user.roleId,
        roleTenantId: user.jobRole?.tenantId ?? null,
        roleName: user.jobRole?.name ?? null,
        primaryDepartmentId: user.primaryDepartmentId,
        primaryDepartmentTenantId: user.primaryDepartment?.tenantId ?? null,
        managerId: user.managerId,
      },
      activeTenantIds: user.tenantMemberships.map((m) => m.tenantId),
      managerActiveInTenant:
        user.managerId !== null &&
        managerTenants.has(`${user.managerId}:${membership.tenantId}`),
    });
    return [
      {
        ...decision,
        membershipId: membership.id,
        tenantId: membership.tenantId,
        userId: membership.userId,
      },
    ];
  });
}

export interface MembershipBackfillApplied {
  updated: number;
  /** Já não estava `PENDING` quando chegou a vez dele (escrita dupla). */
  skipped: number;
  overridesAssigned: number;
}

/** Grava o plano. Cada vínculo numa transação própria. */
export async function applyMembershipRbacBackfill(
  db: PrismaClient,
  plans: readonly MembershipBackfillPlan[],
  now: Date = new Date(),
): Promise<MembershipBackfillApplied> {
  const result: MembershipBackfillApplied = {
    updated: 0,
    skipped: 0,
    overridesAssigned: 0,
  };
  for (const plan of plans) {
    await db.$transaction(async (tx) => {
      const changed = await tx.tenantMembership.updateMany({
        where: { id: plan.membershipId, rbacStatus: "PENDING" },
        data: {
          roleId: plan.roleId,
          legacyRole: plan.legacyRole,
          primaryDepartmentId: plan.primaryDepartmentId,
          managerUserId: plan.managerUserId,
          rbacStatus: plan.status,
          rbacReviewReason: plan.reason,
          rbacSyncedAt: now,
        },
      });
      if (changed.count === 0) {
        result.skipped++;
        return;
      }
      result.updated++;
      if (plan.status === "ACTIVE" && plan.assignOverrides) {
        const moved = await tx.userPermissionOverride.updateMany({
          // Hotfix: linha desvinculada (a pessoa saiu de um escritório)
          // nunca volta a um vínculo. O trigger do banco garante o mesmo.
          where: { userId: plan.userId, membershipId: null, detachedAt: null },
          data: { membershipId: plan.membershipId },
        });
        result.overridesAssigned += moved.count;
      }
    });
  }
  return result;
}

export interface MembershipRbacIntegrity {
  pending: number;
  review: number;
  active: number;
  /** Os quatro abaixo têm de ser zero antes do PR 1B. */
  roleFromOtherTenant: number;
  departmentFromOtherTenant: number;
  managerWithoutMembership: number;
  overrideOutsideMembership: number;
  /** Overrides legados (sem vínculo e não desvinculados) de quem já tem
   * vínculo `ACTIVE`. DENY desvinculado por remoção de vínculo não conta. */
  orphanOverrides: number;
  ok: boolean;
}

/**
 * Conferência para o deploy do PR 1B: nada pendente, nenhum vínculo
 * apontando para cargo/departamento/gestor de outro escritório, nenhum
 * override sem dono. `REVIEW` não reprova (é restrição deliberada), só é
 * contado.
 */
export async function checkMembershipRbacIntegrity(
  db: PrismaClient,
  scope: MembershipBackfillScope = {},
): Promise<MembershipRbacIntegrity> {
  const ids = scope.tenantIds ? [...scope.tenantIds] : null;
  const inScope = ids
    ? Prisma.sql`AND m."tenantId" IN (${Prisma.join(ids)})`
    : Prisma.empty;
  const [counts, crossRole, crossDepartment, strayManager, strayOverride] =
    await Promise.all([
      db.tenantMembership.groupBy({
        by: ["rbacStatus"],
        _count: true,
        ...(ids ? { where: { tenantId: { in: ids } } } : {}),
      }),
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
        SELECT count(*) AS n FROM "UserPermissionOverride" o
        JOIN "TenantMembership" m ON m."id" = o."membershipId"
        WHERE m."userId" <> o."userId" ${inScope}`,
    ]);
  const orphan = await db.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n FROM "UserPermissionOverride" o
    WHERE o."membershipId" IS NULL AND o."detachedAt" IS NULL AND EXISTS (
      SELECT 1 FROM "TenantMembership" m
      WHERE m."userId" = o."userId" AND m."rbacStatus" = 'ACTIVE' ${inScope})`;

  const byStatus = new Map(counts.map((c) => [c.rbacStatus, c._count]));
  const report = {
    pending: byStatus.get("PENDING") ?? 0,
    review: byStatus.get("REVIEW") ?? 0,
    active: byStatus.get("ACTIVE") ?? 0,
    roleFromOtherTenant: Number(crossRole[0]?.n ?? 0),
    departmentFromOtherTenant: Number(crossDepartment[0]?.n ?? 0),
    managerWithoutMembership: Number(strayManager[0]?.n ?? 0),
    overrideOutsideMembership: Number(strayOverride[0]?.n ?? 0),
    orphanOverrides: Number(orphan[0]?.n ?? 0),
  };
  return {
    ...report,
    ok:
      report.pending === 0 &&
      report.roleFromOtherTenant === 0 &&
      report.departmentFromOtherTenant === 0 &&
      report.managerWithoutMembership === 0 &&
      report.overrideOutsideMembership === 0 &&
      report.orphanOverrides === 0,
  };
}
