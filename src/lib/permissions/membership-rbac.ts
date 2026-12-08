/**
 * PR 1A — RBAC por escritório: o cargo, o papel legado, o departamento
 * principal, o gestor e os overrides passam a ter uma cópia POR VÍNCULO
 * (`TenantMembership`). Regras completas em
 * docs/legispro/RBAC_POR_ESCRITORIO.md.
 *
 * Nesta etapa nada LÊ estes campos para autorizar: a autorização continua em
 * `User` (global). Este módulo só:
 * - grava o vínculo junto com o `User` (escrita dupla), em
 *   `syncMembershipRbac`, chamado por quem já grava cargo/departamento/gestor;
 * - decide, sem banco, o que o backfill copia para cada vínculo existente
 *   (`decideMembershipRbac`). O backfill em si está em
 *   `membership-backfill.ts`.
 *
 * Princípio do backfill: nunca ampliar. Só copia o que é inequivocamente do
 * escritório do vínculo; o que é ambíguo vira `REVIEW` (restrito até um
 * administrador daquele escritório revisar), e o que aponta para outro
 * escritório é descartado (estreita, nunca alarga).
 */

import type { Prisma } from "@prisma/client";

export const LEGACY_ROLES = ["ADMIN", "LAWYER", "AUTHOR"] as const;
export type LegacyRole = (typeof LEGACY_ROLES)[number];

export const RBAC_STATUSES = ["PENDING", "ACTIVE", "REVIEW"] as const;
export type RbacStatus = (typeof RBAC_STATUSES)[number];

/** Códigos gravados em `rbacReviewReason` (sem dado pessoal). */
export const RBAC_REASONS = {
  INACTIVE: "VINCULO_INATIVO",
  ROLE_NO_TENANT: "CARGO_SEM_ESCRITORIO",
  ROLE_OTHER_TENANT: "CARGO_DE_OUTRO_ESCRITORIO",
  AMBIGUOUS: "VINCULO_AMBIGUO",
  ROLE_MISMATCH: "PAPEL_INCONSISTENTE",
  UNKNOWN_ROLE: "PAPEL_DESCONHECIDO",
  DEPARTMENT_DROPPED: "DEPARTAMENTO_FORA",
  MANAGER_DROPPED: "GESTOR_FORA",
  /** Hotfix: vínculo inativo reativado (gravado por trigger no banco). */
  REACTIVATED: "VINCULO_REATIVADO",
} as const;

/**
 * Hotfix — overrides que a autorização de hoje (PR 1A, por pessoa) lê:
 * - DENY sempre (de qualquer vínculo, inclusive desvinculado ou inativo):
 *   remover ou desativar um vínculo nunca amplia o acesso em outro escritório;
 * - ALLOW só se ainda não foi ligado a vínculo (legado, antes do backfill) ou
 *   se o vínculo dele está ATIVO. ALLOW desvinculado (a pessoa saiu daquele
 *   escritório) ou de vínculo inativo nunca concede.
 * `isVisibleOverride` é a mesma regra em memória.
 */
export const EFFECTIVE_OVERRIDE_WHERE = {
  OR: [
    { effect: "DENY" },
    { detachedAt: null, membershipId: null },
    { detachedAt: null, membership: { is: { active: true } } },
  ],
} satisfies Prisma.UserPermissionOverrideWhereInput;

/** Mesma regra de `EFFECTIVE_OVERRIDE_WHERE`, para uma linha já carregada. */
export function isVisibleOverride(row: {
  effect: string;
  detachedAt: Date | null;
  membershipId: string | null;
  membershipActive: boolean | null;
}): boolean {
  if (row.effect === "DENY") return true;
  if (row.detachedAt !== null) return false;
  return row.membershipId === null || row.membershipActive === true;
}

export function isLegacyRole(value: unknown): value is LegacyRole {
  return (
    typeof value === "string" &&
    (LEGACY_ROLES as readonly string[]).includes(value)
  );
}

/**
 * Papel legado a partir do NOME do cargo — a mesma regra que
 * `users/repository.ts` sempre usou: cargos customizados caem no nível menos
 * privilegiado.
 */
export function deriveLegacyRole(jobRoleName: string | null): LegacyRole {
  if (jobRoleName === "Administrador") return "ADMIN";
  if (jobRoleName === "Advogado") return "LAWYER";
  return "AUTHOR";
}

/** O que o backfill sabe sobre UM vínculo e a pessoa dele. */
export interface MembershipBackfillInput {
  membership: { tenantId: string; active: boolean };
  user: {
    /** `User.role` (legado, global). */
    role: string;
    roleId: number | null;
    /** Escritório do cargo; `null` = cargo sem escritório (dado legado). */
    roleTenantId: string | null;
    roleName: string | null;
    primaryDepartmentId: number | null;
    /** Escritório do departamento principal; `null` = legado sem escritório. */
    primaryDepartmentTenantId: string | null;
    managerId: number | null;
  };
  /** Escritórios em que a pessoa tem vínculo ATIVO (inclui este, se ativo). */
  activeTenantIds: readonly string[];
  /** O gestor tem vínculo ativo NESTE escritório. */
  managerActiveInTenant: boolean;
}

export interface MembershipBackfillDecision {
  status: Exclude<RbacStatus, "PENDING">;
  /** Códigos de `RBAC_REASONS` separados por vírgula, ou `null`. */
  reason: string | null;
  roleId: number | null;
  legacyRole: LegacyRole;
  primaryDepartmentId: number | null;
  managerUserId: number | null;
  /** Os overrides da pessoa (ainda sem vínculo) passam a ser deste vínculo. */
  assignOverrides: boolean;
}

function restricted(reason: string): MembershipBackfillDecision {
  return {
    status: "REVIEW",
    reason,
    roleId: null,
    legacyRole: "AUTHOR",
    primaryDepartmentId: null,
    managerUserId: null,
    assignOverrides: false,
  };
}

/**
 * Decide o RBAC de um vínculo existente. Puro (sem banco), para ser testado
 * caso a caso.
 *
 * - Vínculo inativo → REVIEW (não concede nada hoje; se for reativado, um
 *   administrador define o cargo).
 * - Cargo de outro escritório ou sem escritório → REVIEW.
 * - Pessoa com mais de um vínculo ativo: só o vínculo do escritório do cargo
 *   recebe cargo, papel e overrides, e só se o papel legado bate com o cargo.
 *   Os demais → REVIEW. Nada é copiado para todos os vínculos.
 * - Departamento principal ou gestor fora do escritório → descartados
 *   (estreita o escopo, nunca alarga), com o motivo registrado.
 */
export function decideMembershipRbac(
  input: MembershipBackfillInput,
): MembershipBackfillDecision {
  const { membership, user } = input;
  if (!membership.active) return restricted(RBAC_REASONS.INACTIVE);

  if (user.roleId !== null) {
    if (user.roleTenantId === null) {
      return restricted(RBAC_REASONS.ROLE_NO_TENANT);
    }
    if (user.roleTenantId !== membership.tenantId) {
      return restricted(RBAC_REASONS.ROLE_OTHER_TENANT);
    }
  }

  const shared = new Set(input.activeTenantIds).size > 1;
  if (shared) {
    if (user.roleId === null) return restricted(RBAC_REASONS.AMBIGUOUS);
    if (user.role !== deriveLegacyRole(user.roleName)) {
      return restricted(RBAC_REASONS.ROLE_MISMATCH);
    }
  }

  const notes: string[] = [];
  let legacyRole: LegacyRole;
  if (isLegacyRole(user.role)) {
    legacyRole = user.role;
  } else {
    legacyRole = "AUTHOR";
    notes.push(RBAC_REASONS.UNKNOWN_ROLE);
  }

  let primaryDepartmentId: number | null = null;
  if (user.primaryDepartmentId !== null) {
    if (user.primaryDepartmentTenantId === membership.tenantId) {
      primaryDepartmentId = user.primaryDepartmentId;
    } else {
      notes.push(RBAC_REASONS.DEPARTMENT_DROPPED);
    }
  }

  let managerUserId: number | null = null;
  if (user.managerId !== null) {
    if (input.managerActiveInTenant) {
      managerUserId = user.managerId;
    } else {
      notes.push(RBAC_REASONS.MANAGER_DROPPED);
    }
  }

  return {
    status: "ACTIVE",
    reason: notes.length > 0 ? notes.join(",") : null,
    roleId: user.roleId,
    legacyRole,
    primaryDepartmentId,
    managerUserId,
    assignOverrides: true,
  };
}

/** Estado de RBAC de um vínculo, como a aplicação grava (escrita dupla). */
export interface MembershipRbacState {
  roleId: number | null;
  legacyRole: LegacyRole;
  primaryDepartmentId: number | null;
  managerUserId: number | null;
}

/** Campos do vínculo para `create`/`update` — o estado vira `ACTIVE`. */
export function membershipRbacData(
  state: MembershipRbacState,
  now: Date = new Date(),
) {
  return {
    roleId: state.roleId,
    legacyRole: state.legacyRole,
    primaryDepartmentId: state.primaryDepartmentId,
    managerUserId: state.managerUserId,
    rbacStatus: "ACTIVE" as const,
    rbacReviewReason: null,
    rbacSyncedAt: now,
  };
}

/**
 * Escrita dupla: grava no vínculo (escritório, pessoa) o mesmo cargo, papel,
 * departamento principal e gestor que acabaram de ser gravados no `User`. Uma
 * edição feita por um administrador do escritório é a revisão autorizada:
 * um vínculo em `REVIEW` passa a `ACTIVE` aqui. Devolve o id do vínculo.
 * Sem vínculo ATIVO naquele escritório: `MembershipNotActiveError` (404).
 */
export async function syncMembershipRbac(
  tx: Prisma.TransactionClient,
  tenantId: string,
  userId: number,
  state: MembershipRbacState,
): Promise<string> {
  // Hotfix: só vínculo ATIVO. Gravar num vínculo inativo o deixaria
  // `ACTIVE` e com o RBAC pronto para voltar a valer numa reativação.
  const membership = await tx.tenantMembership.findFirst({
    where: { tenantId, userId, active: true },
    select: { id: true },
  });
  if (!membership) {
    throw new MembershipNotActiveError();
  }
  await tx.tenantMembership.update({
    where: { id: membership.id },
    data: membershipRbacData(state),
  });
  return membership.id;
}

/** O vínculo do escritório não está (mais) ativo. */
export class MembershipNotActiveError extends Error {
  status = 404;
  constructor() {
    super("Usuário não encontrado.");
    this.name = "MembershipNotActiveError";
  }
}
