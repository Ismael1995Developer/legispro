/**
 * A5.1A — backfill do departamento responsável (fases 2 a 5 do plano em
 * docs/legispro/DEPARTAMENTOS-RESPONSABILIDADE.md).
 *
 * Por escritório, só onde `departmentId` ainda é nulo (nunca substitui um
 * vínculo existente; repetir não muda nada):
 * 1. garante o departamento principal (cria "Geral" só se faltar);
 * 2. cliente/processo COM responsável cujo departamento principal é ativo e
 *    deste escritório → esse departamento, origem RESPONSAVEL. A visibilidade
 *    não muda: no escopo DEPARTMENT esse registro já aparecia pelo
 *    responsável;
 * 3. o resto → departamento principal, origem PRINCIPAL. Essa origem NÃO
 *    abre o escopo DEPARTMENT: o backfill não amplia a visibilidade de
 *    ninguém. Uma pessoa confirma depois (vira MANUAL).
 * Responsáveis existentes ficam como estão.
 */

import { Prisma } from "@prisma/client";
import type { DbClient } from "@/lib/db-transaction";
import { ensurePrimaryDepartment } from "./departamentos";

export interface BackfillResult {
  tenantId: string;
  primaryDepartmentId: number;
  primaryCreated: boolean;
  clients: { responsavel: number; principal: number };
  processes: { responsavel: number; principal: number };
}

async function fill(
  db: DbClient,
  table: "Client" | "Process",
  tenantId: string,
  primaryId: number,
): Promise<{ responsavel: number; principal: number }> {
  const t = Prisma.raw(`"${table}"`);
  const responsavel = await db.$executeRaw`
    UPDATE ${t} r SET "departmentId" = d."id", "departmentSource" = 'RESPONSAVEL',
      "updatedAt" = now()
    FROM "TenantMembership" m JOIN "Department" d ON d."id" = m."primaryDepartmentId"
    WHERE r."tenantId" = ${tenantId} AND r."departmentId" IS NULL
      AND r."responsibleLawyerId" = m."userId"
      AND m."tenantId" = ${tenantId} AND m."rbacStatus" = 'ACTIVE'
      AND d."tenantId" = ${tenantId} AND d."isActive"`;
  const principal = await db.$executeRaw`
    UPDATE ${t} r SET "departmentId" = ${primaryId}, "departmentSource" = 'PRINCIPAL',
      "updatedAt" = now()
    WHERE r."tenantId" = ${tenantId} AND r."departmentId" IS NULL`;
  return { responsavel, principal };
}

export async function backfillTenantResponsibility(
  db: DbClient,
  tenantId: string,
): Promise<BackfillResult> {
  const primary = await ensurePrimaryDepartment(db, tenantId);
  const clients = await fill(db, "Client", tenantId, primary.id);
  const processes = await fill(db, "Process", tenantId, primary.id);
  return {
    tenantId,
    primaryDepartmentId: primary.id,
    primaryCreated: primary.created,
    clients,
    processes,
  };
}

export interface IntegrityReport {
  tenantId: string;
  primaryDepartments: number;
  clientsWithoutDepartment: number;
  processesWithoutDepartment: number;
  /** Vínculo com departamento de OUTRO escritório (deve ser zero). */
  crossTenantLinks: number;
  ok: boolean;
}

/** Fase 5: confere antes de tornar o vínculo obrigatório no banco. */
export async function validateTenantResponsibility(
  db: DbClient,
  tenantId: string,
): Promise<IntegrityReport> {
  const [
    primaryDepartments,
    clientsWithoutDepartment,
    processesWithoutDepartment,
  ] = await Promise.all([
    db.department.count({ where: { tenantId, isPrimary: true } }),
    db.client.count({ where: { tenantId, departmentId: null } }),
    db.process.count({ where: { tenantId, departmentId: null } }),
  ]);
  const [{ n }] = await db.$queryRaw<{ n: number }[]>`
    SELECT (
      (SELECT count(*) FROM "Client" c JOIN "Department" d ON d."id" = c."departmentId"
        WHERE c."tenantId" = ${tenantId} AND d."tenantId" IS DISTINCT FROM c."tenantId")
      + (SELECT count(*) FROM "Process" p JOIN "Department" d ON d."id" = p."departmentId"
        WHERE p."tenantId" = ${tenantId} AND d."tenantId" IS DISTINCT FROM p."tenantId")
    )::int AS n`;
  return {
    tenantId,
    primaryDepartments,
    clientsWithoutDepartment,
    processesWithoutDepartment,
    crossTenantLinks: n,
    ok:
      primaryDepartments === 1 &&
      clientsWithoutDepartment === 0 &&
      processesWithoutDepartment === 0 &&
      n === 0,
  };
}
