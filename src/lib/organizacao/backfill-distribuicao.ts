/**
 * A5.1B — backfill da distribuição de comunicações ANTIGAS (antes da A5.1B
 * elas ficam sem destino: só quem vê tudo as enxerga na caixa).
 *
 * Conservador de propósito:
 * - só comunicação ainda sem distribuição (`routing` nulo) e sem processo
 *   vinculado (a vinculada segue o escopo do processo);
 * - só com evidência: alguma OAB citada no item tem departamento
 *   CONFIGURADO (o fallback para o principal não conta);
 * - OABs de departamentos diferentes → REVISAO (não amplia nada);
 * - sugestão decidida por pessoa (MANUAL) nunca muda;
 * - processos e seus departamentos/responsáveis nunca mudam.
 * Idempotente (repetir não muda nada) e com simulação por padrão.
 */

import type { DbClient } from "@/lib/db-transaction";
import { sijCaseItemSchema } from "@/lib/sij/schema";
import { oabsOfSijItem } from "@/lib/sij/oab";
import { refreshDiscoveries } from "@/lib/processos/discovery";
import { loadTenantOabRoutes, routeFor } from "./distribuicao";

const BATCH = 500;

export interface DistributionBackfillResult {
  tenantId: string;
  apply: boolean;
  scanned: number;
  routedOab: number;
  routedRevisao: number;
  withoutEvidence: number;
  discoveriesRefreshed: number;
}

export async function backfillTenantDistribution(
  db: DbClient,
  tenantId: string,
  options: { apply: boolean },
): Promise<DistributionBackfillResult> {
  const result: DistributionBackfillResult = {
    tenantId,
    apply: options.apply,
    scanned: 0,
    routedOab: 0,
    routedRevisao: 0,
    withoutEvidence: 0,
    discoveriesRefreshed: 0,
  };
  const routes = await loadTenantOabRoutes(db, tenantId, {
    explicitOnly: true,
  });
  if (!routes.size) return result;
  const touched = new Set<string>();
  let cursor = 0;
  for (;;) {
    const rows = await db.courtPublication.findMany({
      where: { tenantId, routing: null, processId: null, id: { gt: cursor } },
      orderBy: { id: "asc" },
      take: BATCH,
      select: { id: true, payload: true, processNumber: true },
    });
    if (!rows.length) break;
    cursor = rows[rows.length - 1].id;
    for (const row of rows) {
      result.scanned++;
      const parsed = sijCaseItemSchema.safeParse(row.payload);
      const route = parsed.success
        ? routeFor(oabsOfSijItem(parsed.data), routes)
        : null;
      if (!route?.routing) {
        result.withoutEvidence++;
        continue;
      }
      if (route.routing === "OAB") result.routedOab++;
      else result.routedRevisao++;
      if (!options.apply) continue;
      // Condição na própria escrita: só se ainda estiver sem distribuição.
      await db.courtPublication.updateMany({
        where: { id: row.id, tenantId, routing: null, processId: null },
        data: route,
      });
      if (row.processNumber) touched.add(row.processNumber);
    }
    if (rows.length < BATCH) break;
  }
  if (options.apply && touched.size) {
    const numbers = [...touched];
    for (let i = 0; i < numbers.length; i += BATCH) {
      result.discoveriesRefreshed += await refreshDiscoveries(
        tenantId,
        numbers.slice(i, i + BATCH),
        db,
      );
    }
  }
  return result;
}

/** Só para o relatório: quantas comunicações e sugestões estão em cada estado. */
export async function distributionReport(db: DbClient, tenantId: string) {
  const [publications, discoveries] = await Promise.all([
    db.$queryRaw<{ routing: string | null; n: number }[]>`
      SELECT "routing", count(*)::int AS n FROM "CourtPublication"
      WHERE "tenantId" = ${tenantId} GROUP BY "routing"`,
    db.$queryRaw<{ routing: string | null; n: number }[]>`
      SELECT "routing", count(*)::int AS n FROM "ProcessDiscovery"
      WHERE "tenantId" = ${tenantId} GROUP BY "routing"`,
  ]);
  const fold = (rows: { routing: string | null; n: number }[]) =>
    Object.fromEntries(rows.map((r) => [r.routing ?? "SEM", r.n]));
  return { publications: fold(publications), discoveries: fold(discoveries) };
}
