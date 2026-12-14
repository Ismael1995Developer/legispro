/**
 * Feature-031.1 — referências a registros e a usuários precisam ser do MESMO
 * escritório da sessão. A FK do banco só garante que o id existe; sem esta
 * checagem, um `adversePartyIds`/`tagIds`/`responsibleId` de outro escritório
 * era aceito (e a resposta devolvia nome e CPF/CNPJ dele).
 *
 * Mesmo critério de `assertRelations` (acoes) e `assertUserInTenant` (users),
 * que são privados e específicos dos seus módulos.
 */

import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import type { Prisma, PrismaClient } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

/** Referência a registro de outro escritório (ou inexistente): HTTP 404, com
 * a mesma mensagem nos dois casos para não revelar que o id existe. */
export class CrossTenantReferenceError extends Error {
  status = 404;
}

/** Usuário sem vínculo ativo com o escritório: HTTP 400 (mesmo status de
 * `assertRelations` em acoes para o responsável). */
export class UserNotInTenantError extends Error {
  status = 400;
}

function uniqueIds(ids: ReadonlyArray<number | null | undefined>): number[] {
  return [...new Set(ids.filter((id): id is number => typeof id === "number"))];
}

/** SEC-003 — filtro Prisma de `User` para "membro ativo deste escritório"
 * (pessoa: agente de IA não é responsável, participante nem destinatário).
 * Usado na LEITURA (destinatários de lembrete, detalhe do evento) como
 * defesa em profundidade: um vínculo antigo com usuário de outro escritório
 * deixa de ser exibido ou notificado, mesmo antes da limpeza dos dados. */
export function activeMemberOf(tenantId: string) {
  return {
    ...HUMAN_ONLY,
    tenantMemberships: { some: { tenantId, active: true } },
  };
}

/** Todos os usuários informados precisam ser pessoas com membership ATIVA no
 * escritório.
 * `null`/`undefined` são ignorados (campo opcional). */
export async function assertActiveMembers(
  db: Db,
  tenantId: string,
  userIds: ReadonlyArray<number | null | undefined>,
  message = "O responsável selecionado não pertence a este escritório",
): Promise<void> {
  const ids = uniqueIds(userIds);
  if (ids.length === 0) return;
  const found = await db.tenantMembership.findMany({
    where: { userId: { in: ids }, tenantId, active: true, user: HUMAN_ONLY },
    select: { userId: true },
  });
  if (new Set(found.map((m) => m.userId)).size !== ids.length) {
    throw new UserNotInTenantError(message);
  }
}

/** Conta quantos ids distintos existem no escritório; o chamador passa a
 * consulta (`findMany`) já filtrada por `tenantId`. */
export function assertAllFound(
  requested: ReadonlyArray<number>,
  found: ReadonlyArray<{ id: number }>,
  message: string,
): void {
  const ids = uniqueIds(requested);
  if (new Set(found.map((row) => row.id)).size !== ids.length) {
    throw new CrossTenantReferenceError(message);
  }
}
