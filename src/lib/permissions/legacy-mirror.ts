/**
 * PR 1B — conferência e correção do espelho global (`User.roleId`, `role`,
 * `primaryDepartmentId`, `managerId`) para ROLLBACK. Regra do espelho:
 * `legacyMirrorFor` em `membership-rbac.ts`.
 *
 * Com o PR 1B no ar, a aplicação grava o espelho em toda mudança de vínculo.
 * Este módulo cobre o que a aplicação não tocou: contas que ninguém editou
 * desde o PR 1A (por exemplo, contas em 2+ escritórios que ainda carregam o
 * cargo global de antes). Rodar antes de um rollback para o código do PR 1A
 * garante que nenhum privilégio de um escritório volte a valer em outro.
 *
 * Plano separado da gravação; idempotente; relatório só com ids e códigos.
 */

import type { PrismaClient } from "@prisma/client";
import {
  legacyMirrorFor,
  MIRROR_MEMBERSHIP_SELECT,
  mirrorLegacyUserRbac,
  type LegacyUserRbacMirror,
} from "./membership-rbac";

export const MIRROR_REASONS = {
  SHARED: "CONTA_COMPARTILHADA",
  RESTRICTED: "VINCULO_RESTRITO",
  NO_MEMBERSHIP: "SEM_VINCULO",
  STALE: "ESPELHO_DESATUALIZADO",
} as const;

export interface LegacyMirrorPlan {
  userId: number;
  reason: (typeof MIRROR_REASONS)[keyof typeof MIRROR_REASONS];
  from: LegacyUserRbacMirror;
  to: LegacyUserRbacMirror;
}

export interface LegacyMirrorReport {
  plans: LegacyMirrorPlan[];
  /**
   * Contas em 2+ escritórios com exceções individuais. O código do PR 1A lê
   * exceções por pessoa (sem escritório): em rollback, a exceção de um
   * escritório valeria nos outros. Contado para a FORGE decidir antes de um
   * rollback; nada é apagado aqui.
   */
  sharedAccountsWithOverrides: number;
}

function sameMirror(a: LegacyUserRbacMirror, b: LegacyUserRbacMirror) {
  return (
    a.roleId === b.roleId &&
    a.role === b.role &&
    a.primaryDepartmentId === b.primaryDepartmentId &&
    a.managerId === b.managerId
  );
}

/** Quem tem o espelho diferente do que os vínculos mandam (não grava). */
export async function planLegacyMirror(
  db: PrismaClient,
): Promise<LegacyMirrorReport> {
  const users = await db.user.findMany({
    select: {
      id: true,
      role: true,
      roleId: true,
      primaryDepartmentId: true,
      managerId: true,
      tenantMemberships: {
        where: { active: true },
        select: MIRROR_MEMBERSHIP_SELECT,
      },
      _count: { select: { permissionOverrides: true } },
    },
    orderBy: { id: "asc" },
  });

  const plans: LegacyMirrorPlan[] = [];
  let sharedAccountsWithOverrides = 0;
  for (const user of users) {
    const memberships = user.tenantMemberships;
    if (memberships.length > 1 && user._count.permissionOverrides > 0) {
      sharedAccountsWithOverrides++;
    }
    const from: LegacyUserRbacMirror = {
      roleId: user.roleId,
      role: user.role as LegacyUserRbacMirror["role"],
      primaryDepartmentId: user.primaryDepartmentId,
      managerId: user.managerId,
    };
    const to = legacyMirrorFor(memberships);
    if (sameMirror(from, to)) continue;
    const reason =
      memberships.length > 1
        ? MIRROR_REASONS.SHARED
        : memberships.length === 0
          ? MIRROR_REASONS.NO_MEMBERSHIP
          : memberships[0].rbacStatus !== "ACTIVE"
            ? MIRROR_REASONS.RESTRICTED
            : MIRROR_REASONS.STALE;
    plans.push({ userId: user.id, reason, from, to });
  }
  return { plans, sharedAccountsWithOverrides };
}

/**
 * Grava o espelho de cada pessoa do plano, recalculado dentro da transação
 * (sob a mesma trava por pessoa que a aplicação usa), então uma edição feita
 * entre o plano e a gravação nunca é sobrescrita por um valor velho.
 */
export async function applyLegacyMirror(
  db: PrismaClient,
  plans: readonly LegacyMirrorPlan[],
): Promise<{ updated: number }> {
  let updated = 0;
  for (const plan of plans) {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"legispro:user-membership"}), ${plan.userId}::int)`;
      await mirrorLegacyUserRbac(tx, plan.userId);
    });
    updated++;
  }
  return { updated };
}
