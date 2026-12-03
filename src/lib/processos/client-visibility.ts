/**
 * Quem pode ver o NOME de um cliente numa tela que parte de um processo.
 *
 * Ver o processo não implica ver o cliente: `clients:VIEW` tem o próprio
 * escopo. Três estados distintos, que a tela nunca mistura:
 * - `ok`: há cliente vinculado e a pessoa pode vê-lo (mostra o nome);
 * - `restricted`: há cliente vinculado, mas a pessoa NÃO pode vê-lo (o nome
 *   não sai do servidor; a tela mostra "Cliente com acesso restrito");
 * - `unlinked`: não há cliente vinculado ("Cliente não vinculado").
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  clientScopeWhere,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";

export type ClientAccess = "ok" | "restricted" | "unlinked";

export interface ClientGrant {
  scope: PermissionScope;
  ctx: ScopeContext;
}

/** Dos `ids` de cliente, os que a pessoa pode ver. `grant` nulo = sem
 * `clients:VIEW`: nenhum. ALL: todos, sem consulta. Uma consulta em lote. */
export async function visibleClientIds(
  tenantId: string,
  ids: number[],
  grant: ClientGrant | null,
  db: DbClient = prisma,
): Promise<Set<number>> {
  const unique = [...new Set(ids)];
  if (!grant || !unique.length) return new Set();
  const scoped: Prisma.ClientWhereInput | undefined = clientScopeWhere(
    grant.scope,
    grant.ctx,
  );
  if (scoped === undefined) return new Set(unique);
  const rows = await db.client.findMany({
    where: { AND: [{ tenantId, id: { in: unique } }, scoped] },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}

export function clientAccessOf(
  clientId: number | null | undefined,
  visible: ReadonlySet<number>,
): ClientAccess {
  if (clientId == null) return "unlinked";
  return visible.has(clientId) ? "ok" : "restricted";
}
