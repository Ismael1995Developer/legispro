/**
 * A5.1A — departamento principal e departamento responsável.
 *
 * - Todo escritório tem EXATAMENTE um departamento principal: o índice único
 *   parcial impede dois; `ensurePrimaryDepartment` garante um (cria "Geral"
 *   só quando falta e nunca mexe nos departamentos existentes).
 * - Clientes e processos têm departamento responsável (obrigatório em todo
 *   cadastro novo) e, opcionalmente, um usuário responsável.
 * - Toda escolha é conferida no servidor: departamento ativo do escritório,
 *   responsável ativo no escritório e com permissão de ver o recurso.
 * - Trocas de departamento ou responsável são transferências: exigem
 *   permissão de edição e escopo sobre o registro, e ficam na auditoria.
 */

import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { runInTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import {
  membershipAuthzSelect,
  membershipGrant,
  tenantGrant,
  toMembershipAuthz,
} from "@/lib/permissions/repository";

export class OrganizationError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "OrganizationError";
  }
}

export const PRIMARY_DEFAULT = { name: "Geral", code: "GERAL" } as const;

/** Origem do departamento responsável (CHECK na migration). */
export type DepartmentSource = "MANUAL" | "RESPONSAVEL" | "PRINCIPAL";

/** Recursos com departamento responsável. */
export type ResponsibilityResource = "clients" | "processes";

/** Trava por escritório para decisões sobre o principal. */
async function lockTenant(tx: Prisma.TransactionClient, tenantId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(71051, hashtext(${tenantId}))`;
}

/**
 * Garante um departamento principal. Já existe → devolve. Senão, marca um
 * "Geral" ATIVO que já exista; se não houver, cria "Geral" (ou, com o nome
 * ocupado por um inativo, "Departamento principal"). Idempotente e seguro
 * sob concorrência (trava + índice único parcial).
 */
export async function ensurePrimaryDepartment(
  db: DbClient,
  tenantId: string,
  actorId: number | null = null,
): Promise<{ id: number; created: boolean }> {
  return runInTransaction(db, async (tx) => {
    await lockTenant(tx, tenantId);
    const current = await tx.department.findFirst({
      where: { tenantId, isPrimary: true },
      select: { id: true },
    });
    if (current) return { id: current.id, created: false };

    const geral = await tx.department.findFirst({
      where: {
        tenantId,
        isActive: true,
        name: { equals: PRIMARY_DEFAULT.name, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (geral) {
      await tx.department.update({
        where: { id: geral.id },
        data: { isPrimary: true },
      });
      await recordAudit(
        {
          actorId,
          tenantId,
          action: "DEPARTMENT_PRIMARY_SET",
          entityType: "Department",
          entityId: geral.id,
          changes: { reason: "ensure", created: false },
        },
        tx,
      );
      return { id: geral.id, created: false };
    }

    const taken = await tx.department.findMany({
      where: { tenantId },
      select: { name: true, code: true },
    });
    const names = new Set(taken.map((d) => d.name.toLowerCase()));
    const codes = new Set(taken.map((d) => d.code.toLowerCase()));
    let name: string = PRIMARY_DEFAULT.name;
    let code: string = PRIMARY_DEFAULT.code;
    if (names.has(name.toLowerCase()) || codes.has(code.toLowerCase())) {
      name = "Departamento principal";
      code = "PRINCIPAL";
      for (
        let n = 2;
        names.has(name.toLowerCase()) || codes.has(code.toLowerCase());
        n++
      ) {
        name = `Departamento principal ${n}`;
        code = `PRINCIPAL${n}`;
      }
    }
    const created = await tx.department.create({
      data: {
        tenantId,
        name,
        code,
        description: "Departamento principal do escritório.",
        isPrimary: true,
        isActive: true,
        createdById: actorId,
      },
      select: { id: true },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "DEPARTMENT_PRIMARY_CREATED",
        entityType: "Department",
        entityId: created.id,
        changes: { name, code },
      },
      tx,
    );
    return { id: created.id, created: true };
  });
}

/** Troca o principal. O novo precisa ser do escritório e estar ativo. */
export async function setPrimaryDepartment(
  tenantId: string,
  departmentId: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<void> {
  await runInTransaction(db, async (tx) => {
    await lockTenant(tx, tenantId);
    const target = await tx.department.findFirst({
      where: { id: departmentId, tenantId },
      select: { id: true, isActive: true, isPrimary: true },
    });
    if (!target)
      throw new OrganizationError("Departamento não encontrado.", 404);
    if (!target.isActive) {
      throw new OrganizationError(
        "Ative o departamento antes de torná-lo principal.",
        409,
      );
    }
    if (target.isPrimary) return;
    const previous = await tx.department.findFirst({
      where: { tenantId, isPrimary: true },
      select: { id: true },
    });
    await tx.department.updateMany({
      where: { tenantId, isPrimary: true },
      data: { isPrimary: false },
    });
    await tx.department.update({
      where: { id: departmentId },
      data: { isPrimary: true },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "DEPARTMENT_PRIMARY_SET",
        entityType: "Department",
        entityId: departmentId,
        changes: { from: previous?.id ?? null, to: departmentId },
      },
      tx,
    );
  });
}

/** Departamento ativo do escritório, ou erro 400 (sem revelar outro tenant). */
export async function assertDepartmentInTenant(
  db: DbClient,
  tenantId: string,
  departmentId: number,
): Promise<void> {
  const found = await db.department.findFirst({
    where: { id: departmentId, tenantId, isActive: true },
    select: { id: true },
  });
  if (!found) {
    throw new OrganizationError(
      "Departamento inválido ou inativo neste escritório.",
      400,
    );
  }
}

/**
 * Sugestão de departamento para um cadastro: o principal do usuário (se for
 * ativo e deste escritório), depois um adicional, depois o principal do
 * escritório.
 */
export async function suggestDepartmentId(
  db: DbClient,
  tenantId: string,
  userId: number,
): Promise<number> {
  // PR 1B: departamentos da pessoa NESTE escritório (vínculo `ACTIVE`).
  const membership = await db.tenantMembership.findFirst({
    where: { tenantId, userId, active: true, rbacStatus: "ACTIVE" },
    select: {
      primaryDepartment: {
        select: { id: true, tenantId: true, isActive: true },
      },
    },
  });
  const additional = membership
    ? await db.userDepartment.findMany({
        where: { userId, department: { tenantId } },
        select: {
          department: { select: { id: true, tenantId: true, isActive: true } },
        },
      })
    : [];
  const candidates = [
    membership?.primaryDepartment,
    ...additional.map((d) => d.department),
  ];
  const own = candidates.find(
    (d) => d && d.tenantId === tenantId && d.isActive,
  );
  if (own) return own.id;
  return (await ensurePrimaryDepartment(db, tenantId, userId)).id;
}

/** Departamento para gravar: o informado (validado) ou a sugestão. */
export async function resolveDepartmentForWrite(
  db: DbClient,
  tenantId: string,
  userId: number,
  departmentId: number | null | undefined,
): Promise<number> {
  if (typeof departmentId === "number") {
    await assertDepartmentInTenant(db, tenantId, departmentId);
    return departmentId;
  }
  return suggestDepartmentId(db, tenantId, userId);
}

/**
 * Campos de departamento de um cadastro NOVO, para todo caminho (tela,
 * importação, conversão de lead/agendamento, A3/A4): o informado (ativo e
 * deste escritório) ou a sugestão (do usuário, senão o principal). Sem
 * escritório (legado), nada.
 */
export async function departmentDataForCreate(
  db: DbClient,
  tenantId: string | null,
  userId: number | null | undefined,
  departmentId?: number | null,
): Promise<{ departmentId?: number; departmentSource?: "MANUAL" }> {
  if (!tenantId) return {};
  if (typeof departmentId === "number") {
    await assertDepartmentInTenant(db, tenantId, departmentId);
    return { departmentId, departmentSource: "MANUAL" };
  }
  const suggested = userId
    ? await suggestDepartmentId(db, tenantId, userId)
    : (await ensurePrimaryDepartment(db, tenantId)).id;
  return { departmentId: suggested, departmentSource: "MANUAL" };
}

export interface EligibleResponsible {
  id: number;
  name: string;
  departmentIds: number[];
}

/** Quem pode ser responsável: pessoa ativa do escritório que VÊ o recurso
 * (administrador ou com `<recurso>:VIEW` em qualquer escopo — sendo a
 * responsável, ela entra no próprio escopo). */
export async function listEligibleResponsibles(
  tenantId: string,
  resource: ResponsibilityResource,
  db: DbClient = prisma,
): Promise<EligibleResponsible[]> {
  // PR 1B: papel, permissões e departamentos do VÍNCULO deste escritório.
  const members = await db.tenantMembership.findMany({
    where: {
      tenantId,
      active: true,
      rbacStatus: "ACTIVE",
      user: { ...HUMAN_ONLY, status: { notIn: ["INACTIVE", "SUSPENDED"] } },
    },
    select: {
      ...membershipAuthzSelect,
      user: {
        select: {
          id: true,
          name: true,
          kind: true,
          additionalDepartments: {
            where: { department: { tenantId } },
            select: { departmentId: true },
          },
        },
      },
    },
    orderBy: { user: { name: "asc" } },
  });
  const out: EligibleResponsible[] = [];
  for (const row of members) {
    const authz = toMembershipAuthz(row);
    if (!(await membershipGrant(authz, resource, "VIEW"))) continue;
    out.push({
      id: row.user.id,
      name: row.user.name,
      departmentIds: [
        ...new Set([
          ...(authz.primaryDepartmentId ? [authz.primaryDepartmentId] : []),
          ...row.user.additionalDepartments.map((d) => d.departmentId),
        ]),
      ],
    });
  }
  return out;
}

/** Responsável inválido (fora do escritório, inativo ou sem acesso): 400. */
export async function assertEligibleResponsible(
  db: DbClient,
  tenantId: string,
  resource: ResponsibilityResource,
  userId: number | null | undefined,
): Promise<void> {
  if (typeof userId !== "number") return;
  const member = await db.tenantMembership.findFirst({
    where: {
      tenantId,
      userId,
      active: true,
      user: { ...HUMAN_ONLY, status: { notIn: ["INACTIVE", "SUSPENDED"] } },
    },
    select: { id: true },
  });
  // PR 1B: papel e permissões do vínculo NESTE escritório.
  const allowed =
    !!member && !!(await tenantGrant(userId, tenantId, resource, "VIEW"));
  if (!allowed) {
    throw new OrganizationError(
      "O responsável selecionado não pertence a este escritório ou não tem acesso a este cadastro.",
      400,
    );
  }
}
