/**
 * A5.1B — distribuição por OAB.
 *
 * Cada OAB monitorada do escritório pode ter departamento de destino e
 * responsável padrão. A comunicação NOVA recebe o destino das OABs que ela
 * cita:
 * - uma OAB, ou várias que apontam para o MESMO departamento → `OAB`, com
 *   esse departamento (o responsável só quando é um só);
 * - OABs de departamentos DIFERENTES → `REVISAO`, sem departamento: só quem
 *   vê tudo enxerga até uma pessoa autorizada decidir. Nada fica mais
 *   visível por causa do conflito;
 * - nenhuma OAB do escritório com destino → sem distribuição (nulo).
 *
 * O destino é gravado na hora da ingestão e não muda depois: trocar o
 * destino da OAB vale só para o que chegar a partir dali. Processos nunca
 * são criados aqui, e departamento ou responsável de processo existente
 * nunca são alterados.
 */

import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { can } from "@/lib/permissions/engine";
import { getEffectivePermissions } from "@/lib/permissions/repository";
import type { NormalizedOab } from "@/lib/sij/oab";
import { recordAudit } from "@/lib/audit";
import {
  OrganizationError,
  assertDepartmentInTenant,
  assertEligibleResponsible,
  ensurePrimaryDepartment,
} from "./departamentos";

export interface OabRoute {
  departmentId: number | null;
  responsibleUserId: number | null;
}

export type Routing = "OAB" | "REVISAO";

export interface RoutingResult {
  departmentId: number | null;
  responsibleUserId: number | null;
  routing: Routing | null;
}

export const NO_ROUTING: RoutingResult = {
  departmentId: null,
  responsibleUserId: null,
  routing: null,
};

/** Destino efetivo de cada OAB do escritório, já validado:
 * - departamento ativo do próprio escritório; senão o principal, se a OAB
 *   usa o principal como fallback; senão nenhum;
 * - responsável padrão ativo no escritório e com acesso a processos;
 *   senão nenhum. */
export async function loadTenantOabRoutes(
  db: DbClient,
  tenantId: string,
  /** Backfill: só departamento configurado (o fallback não é evidência). */
  options: { explicitOnly?: boolean } = {},
): Promise<Map<NormalizedOab, OabRoute>> {
  const rows = await db.monitoredOab.findMany({
    where: { tenantId },
    select: {
      uf: true,
      number: true,
      usePrimaryFallback: true,
      departmentId: true,
      department: { select: { tenantId: true, isActive: true } },
      defaultResponsibleId: true,
    },
  });
  const routes = new Map<NormalizedOab, OabRoute>();
  if (!rows.length) return routes;

  let primaryId: number | null = null;
  const primary = async () =>
    (primaryId ??= (await ensurePrimaryDepartment(db, tenantId)).id);

  const eligible = new Map<number, boolean>();
  const isEligible = async (userId: number) => {
    if (!eligible.has(userId)) {
      const member = await db.tenantMembership.findFirst({
        where: {
          tenantId,
          userId,
          active: true,
          user: { status: { notIn: ["INACTIVE", "SUSPENDED"] } },
        },
        select: { user: { select: { role: true } } },
      });
      eligible.set(
        userId,
        !!member &&
          (member.user.role === "ADMIN" ||
            Boolean(
              can(await getEffectivePermissions(userId), "processes", "VIEW"),
            )),
      );
    }
    return eligible.get(userId)!;
  };

  for (const row of rows) {
    const validDepartment =
      row.departmentId != null &&
      row.department?.tenantId === tenantId &&
      row.department.isActive;
    const departmentId = validDepartment
      ? row.departmentId
      : row.usePrimaryFallback && !options.explicitOnly
        ? await primary()
        : null;
    const responsibleUserId =
      row.defaultResponsibleId != null &&
      (await isEligible(row.defaultResponsibleId))
        ? row.defaultResponsibleId
        : null;
    routes.set(`${row.uf}:${row.number}`, { departmentId, responsibleUserId });
  }
  return routes;
}

/** Destino de uma comunicação pelas OABs que ela cita. */
export function routeFor(
  cited: Iterable<NormalizedOab>,
  routes: ReadonlyMap<NormalizedOab, OabRoute>,
): RoutingResult {
  const matched = [...new Set(cited)]
    .map((oab) => routes.get(oab))
    .filter((r): r is OabRoute => !!r && r.departmentId !== null);
  if (!matched.length) return NO_ROUTING;
  const departments = new Set(matched.map((r) => r.departmentId));
  if (departments.size > 1) {
    return { departmentId: null, responsibleUserId: null, routing: "REVISAO" };
  }
  const responsibles = new Set(
    matched
      .map((r) => r.responsibleUserId)
      .filter((id): id is number => id !== null),
  );
  return {
    departmentId: matched[0].departmentId,
    responsibleUserId: responsibles.size === 1 ? [...responsibles][0] : null,
    routing: "OAB",
  };
}

/** Configuração de distribuição de uma OAB (tela de OABs monitoradas). */
export async function setOabDistribution(
  tenantId: string,
  oabId: number,
  input: {
    departmentId: number | null;
    defaultResponsibleId: number | null;
    usePrimaryFallback: boolean;
  },
  actorId: number,
  db: typeof prisma = prisma,
): Promise<void> {
  const oab = await db.monitoredOab.findFirst({
    where: { id: oabId, tenantId },
    select: {
      id: true,
      departmentId: true,
      defaultResponsibleId: true,
      usePrimaryFallback: true,
    },
  });
  if (!oab) throw new OrganizationError("OAB não encontrada.", 404);
  if (input.departmentId !== null) {
    await assertDepartmentInTenant(db, tenantId, input.departmentId);
  }
  await assertEligibleResponsible(
    db,
    tenantId,
    "processes",
    input.defaultResponsibleId,
  );
  await db.$transaction(async (tx) => {
    await tx.monitoredOab.update({ where: { id: oab.id }, data: input });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "OAB_DISTRIBUTION_SET",
        entityType: "MonitoredOab",
        entityId: oab.id,
        changes: {
          before: {
            departmentId: oab.departmentId,
            defaultResponsibleId: oab.defaultResponsibleId,
            usePrimaryFallback: oab.usePrimaryFallback,
          },
          after: input,
        },
      },
      tx,
    );
  });
}
