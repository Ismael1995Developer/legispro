/**
 * Audiências a confirmar — audiências que o TEXTO de uma comunicação já
 * gravada indica e que ainda não foram registradas no processo.
 *
 * Por que existe: o SIJ só entrega comunicações do Diário; não há audiência
 * estruturada (docs/monitoramento-juridico/SIJ-API-MATRIX.md). A data sai do
 * texto (`findHearingMention`) e por isso NUNCA vira `Hearing` sozinha: aparece
 * aqui como "aguardando confirmação", com a fonte e o trecho, no Dashboard, na
 * Agenda e na ficha do processo. Ao conferir e salvar, a pessoa cria a
 * audiência (com `sourcePublicationId`), que então entra na Agenda, no
 * Dashboard, no Google Agenda e nos lembretes como qualquer outra.
 *
 * Só lê o banco local (nenhuma chamada a fornecedor). Some da lista quando:
 * - a comunicação já gerou uma audiência (`Hearing.sourcePublicationId`);
 * - já existe audiência do processo no mesmo dia (cadastrada por qualquer via);
 * - a comunicação foi tratada ou descartada na caixa;
 * - a data indicada já passou.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { saoPauloDateKey } from "@/lib/datas";
import { startOfToday } from "@/lib/dashboard/date";
import { formatCnj } from "@/lib/processos/cnj";
import {
  clientAccessOf,
  visibleClientIds,
  type ClientAccess,
  type ClientGrant,
} from "@/lib/processos/client-visibility";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  processScopeWhere,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { findHearingMention, type HearingTypeHint } from "./hearing-hint";

export const HEARING_CANDIDATE_STATUS = "AGUARDANDO_CONFIRMACAO" as const;

/** Comunicações mais antigas que isto não são lidas (audiência marcada com
 * mais de um ano de antecedência é rara; a caixa continua mostrando tudo). */
const LOOKBACK_DAYS = 365;
/** Teto de comunicações lidas por consulta (o texto é analisado em memória). */
const SCAN_LIMIT = 300;

export interface HearingCandidateDTO {
  status: typeof HEARING_CANDIDATE_STATUS;
  publicationId: number;
  processId: number;
  processNumber: string | null;
  /** Nome do cliente vinculado; nulo se não há cliente ou se a pessoa não
   * pode vê-lo (ver `clientAccess`). Nunca sai nome protegido. */
  clientName: string | null;
  clientAccess: ClientAccess;
  /** Data e hora indicadas no texto (São Paulo). */
  date: string; // YYYY-MM-DD
  time: string | null; // HH:mm
  type: HearingTypeHint | null;
  /** Trecho do texto de onde a indicação saiu. */
  evidence: string;
  /** De onde veio: a comunicação do monitoramento. */
  source: {
    availableAt: string; // YYYY-MM-DD
    tribunal: string | null;
    orgao: string | null;
    tipoComunicacao: string | null;
    link: string | null;
  };
  /** Outra audiência ainda agendada no processo (possível redesignação). */
  otherScheduledAt: string | null;
}

interface ScopeGrant {
  scope: PermissionScope;
  ctx: ScopeContext;
}

/**
 * Quem vê uma audiência a confirmar: precisa ver processos E audiências.
 * A sugestão ainda não tem responsável, então vale o do processo — o mesmo
 * fallback de `getHearingOwner` —, recortado pelos dois escopos.
 * `null` = sem acesso; `undefined` = sem filtro (escritório inteiro).
 */
export function hearingCandidateScope(
  processes: ScopeGrant | null,
  hearings: ScopeGrant | null,
): Prisma.CourtPublicationWhereInput | null | undefined {
  if (!processes || !hearings) return null;
  const parts = [
    processScopeWhere(processes.scope, processes.ctx),
    processScopeWhere(hearings.scope, hearings.ctx),
  ].filter((p): p is Prisma.ProcessWhereInput => p !== undefined);
  if (!parts.length) return undefined;
  return { AND: parts.map((process) => ({ process })) };
}

/** Padrão: sem restrição de cliente (chamador que já filtrou). */
const FULL_CLIENT_GRANT: ClientGrant = {
  scope: "ALL",
  ctx: { userId: 0, departmentPeerIds: [] },
};

export interface ListHearingCandidatesOptions {
  /** Escopo de quem lista (sempre por AND). */
  scopeWhere?: Prisma.CourtPublicationWhereInput;
  /** Permissão `clients:VIEW` de quem lista (nula = sem acesso a clientes). */
  clientGrant?: ClientGrant | null;
  processId?: number;
  now?: Date;
  limit?: number;
}

export async function listHearingCandidates(
  tenantId: string,
  options: ListHearingCandidatesOptions = {},
  db: DbClient = prisma,
): Promise<{ items: HearingCandidateDTO[]; total: number }> {
  const now = options.now ?? new Date();
  const todayKey = saoPauloDateKey(now);
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000);

  const rows = await db.courtPublication.findMany({
    where: {
      tenantId,
      ...(options.scopeWhere ? { AND: [options.scopeWhere] } : {}),
      processId: options.processId ?? { not: null },
      status: { in: ["NOVA", "VINCULADA"] },
      category: { not: "SIGILOSO" },
      availableAt: { gte: since },
      hearing: { is: null },
      text: { contains: "audi", mode: "insensitive" },
    },
    orderBy: [{ availableAt: "desc" }, { id: "desc" }],
    take: SCAN_LIMIT,
    select: {
      id: true,
      processId: true,
      availableAt: true,
      tribunal: true,
      orgao: true,
      tipoComunicacao: true,
      link: true,
      text: true,
      process: {
        select: {
          processNumber: true,
          client: { select: { id: true, name: true } },
        },
      },
    },
  });

  // Mais recente primeiro: se duas comunicações indicam a mesma audiência,
  // fica a última (a que a pessoa vai querer conferir).
  const seen = new Set<string>();
  const found: Array<{
    row: (typeof rows)[number];
    processId: number;
    mention: NonNullable<ReturnType<typeof findHearingMention>>;
  }> = [];
  for (const row of rows) {
    if (row.processId === null) continue;
    const mention = findHearingMention(row.text);
    if (!mention || mention.date < todayKey) continue;
    const key = `${row.processId}:${mention.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ row, processId: row.processId, mention });
  }
  if (!found.length) return { items: [], total: 0 };

  // Audiências já registradas (qualquer origem e status) dos processos.
  const hearings = await db.hearing.findMany({
    where: {
      processId: { in: [...new Set(found.map((f) => f.processId))] },
      process: { tenantId },
      date: { gte: startOfToday(now) },
    },
    select: { processId: true, date: true, status: true },
    orderBy: { date: "asc" },
  });
  const registeredDays = new Set(
    hearings.map((h) => `${h.processId}:${saoPauloDateKey(h.date)}`),
  );

  const visibleClients = await visibleClientIds(
    tenantId,
    found.map((f) => f.row.process?.client?.id).filter((v) => v != null),
    options.clientGrant === undefined ? FULL_CLIENT_GRANT : options.clientGrant,
    db,
  );
  const items = found
    .filter((f) => !registeredDays.has(`${f.processId}:${f.mention.date}`))
    .map(({ row, processId, mention }): HearingCandidateDTO => {
      const other = hearings.find(
        (h) => h.processId === processId && h.status === "agendada",
      );
      return {
        status: HEARING_CANDIDATE_STATUS,
        publicationId: row.id,
        processId,
        processNumber: row.process?.processNumber
          ? formatCnj(row.process.processNumber)
          : null,
        clientName:
          clientAccessOf(row.process?.client?.id, visibleClients) === "ok"
            ? (row.process?.client?.name ?? null)
            : null,
        clientAccess: clientAccessOf(row.process?.client?.id, visibleClients),
        date: mention.date,
        time: mention.time,
        type: mention.type,
        evidence: mention.evidence,
        source: {
          availableAt: row.availableAt.toISOString().slice(0, 10),
          tribunal: row.tribunal,
          orgao: row.orgao,
          tipoComunicacao: row.tipoComunicacao,
          link: row.link,
        },
        otherScheduledAt: other ? other.date.toISOString() : null,
      };
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.time ?? "").localeCompare(b.time ?? ""),
    );

  const limit = options.limit ?? items.length;
  return { items: items.slice(0, limit), total: items.length };
}
