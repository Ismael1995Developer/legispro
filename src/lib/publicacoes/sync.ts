/**
 * Sincronização SIJ → `CourtPublication` (cron 2x/dia + botão do Admin).
 *
 * - Janela incremental: fim da última execução OK − 3 dias (cobre publicação
 *   tardia); primeira execução = 30 dias; teto de 90 dias. Só execução OK
 *   avança a janela (Feature-031.7): PARTIAL (limite de páginas ou item com
 *   erro) deixa o que não foi lido para trás, e avançar a janela o perderia.
 * - Idempotente: upsert por (provider, externalId). Repetir não duplica
 *   publicação nem sugestão.
 * - Nunca desfaz trabalho humano: em publicação já existente só atualiza
 *   metadados do provedor (lastSeenAt, remoteViewed e texto se o hash mudou).
 *   Status/processo/triagem são da pessoa. Única exceção: publicação ainda
 *   NOVA cujo CNJ agora corresponde a UM processo é vinculada.
 * - Uma execução por vez: índice único parcial (status = RUNNING) — a
 *   segunda chamada recebe P2002 e volta SKIPPED.
 * - Sem transação no lote (mesmo princípio do meta-sync): falha num item não
 *   apaga o que já foi gravado; a execução termina PARTIAL.
 * - Nunca loga nem grava o token: mensagens de erro são as do SijApiError.
 *
 * Feature-025.4 — POR ESCRITÓRIO: o token é da PLATAFORMA (`SIJ_API_TOKEN`,
 * ver `sij/config.ts`; MJ-003), toda consulta/gravação com `tenantId`, uma
 * execução RUNNING por escritório, e a OAB: só roda com ao menos uma OAB
 * cadastrada e só grava publicação que cita a OAB de um advogado do escritório
 * (ver `sij/oab.ts`).
 *
 * Bloco A1 (MJ-001): com `SIJ_CENTRAL_SYNC=1` o cron deixa de chamar esta
 * função por escritório; a ingestão central (`sij/central-sync.ts`) busca a
 * janela UMA vez por conta e reaproveita `processPage` para gravar em cada
 * escritório. Este caminho fica como alternativa (flag desligada = hoje).
 */

import { notifyResponsibleOfPublication } from "./notify-responsible";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { addDaysToDateKey, saoPauloDateKey } from "@/lib/datas";
import { getSijConfig, type SijConfig } from "@/lib/sij/config";
import { fetchSijCases, SijApiError } from "@/lib/sij/client";
import { sijCaseItemSchema } from "@/lib/sij/schema";
import {
  getTenantOabSummary,
  itemMatchesOabs,
  oabsOfSijItem,
  type NormalizedOab,
} from "@/lib/sij/oab";
import {
  normalizeSijItem,
  SIJ_PROVIDER,
  type NormalizedPublication,
} from "@/lib/sij/normalize";
import { applyRulesForPublication, getAutomationSwitches } from "./rules";
import { extractValuesForPublication } from "@/lib/processos/value-repository";
import { refreshDiscoveriesDetailed } from "@/lib/processos/discovery";
import { notifyDiscoveredProcesses } from "@/lib/notificacoes/juridicas";
import {
  loadTenantOabRoutes,
  routeFor,
  type OabRoute,
} from "@/lib/organizacao/distribuicao";

export const FIRST_SYNC_DAYS = 30;
export const MAX_WINDOW_DAYS = 90;
export const OVERLAP_DAYS = 3;
export const PAGE_SIZE = 500;
export const MAX_PAGES = 20;
/** RUNNING mais velho que isso é tratado como execução abandonada (crash). */
export const STALE_RUN_MS = 15 * 60 * 1000;

export type SyncTrigger = "CRON" | "MANUAL";

export interface SyncCounters {
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  linked: number;
  suggested: number;
  /** Movidas na hora por regra AUTOMATICO (com "Desfazer"). */
  applied: number;
}

export interface SyncResult {
  runId: number | null;
  status: "OK" | "PARTIAL" | "FAILED" | "SKIPPED";
  skippedReason?: "RUNNING" | "NOT_CONFIGURED" | "PAUSED" | "NO_OAB";
  windowFrom: string | null;
  windowTo: string | null;
  counters: SyncCounters;
  errorCode: string | null;
  errorMessage: string | null;
}

export const emptyCounters = (): SyncCounters => ({
  fetched: 0,
  created: 0,
  updated: 0,
  skipped: 0,
  linked: 0,
  suggested: 0,
  applied: 0,
});

export interface SyncOptions {
  tenantId: string;
  trigger: SyncTrigger;
  actorId?: number | null;
  db?: DbClient;
  /** Injetável nos testes. `undefined` = lê do escritório. */
  config?: SijConfig | null;
  /** Injetável nos testes. `undefined` = OAB dos advogados do escritório. */
  oabs?: ReadonlySet<NormalizedOab>;
  now?: Date;
  retryBaseMs?: number;
}

/** A execução que serve de base para a próxima janela: só a que terminou OK.
 * Com PARTIAL entrando aqui, a janela seguinte começava depois do que o
 * limite de páginas ou um item com erro deixou sem ler — e isso nunca mais
 * era buscado. Repetir a janela é seguro (upsert idempotente). */
export function lastSuccessfulRunWhere(tenantId: string) {
  return { tenantId, provider: SIJ_PROVIDER, status: "OK" } as const;
}

/** Janela [from, to] em chaves YYYY-MM-DD (fuso de São Paulo). */
export function computeWindow(
  lastWindowTo: string | null,
  now: Date,
): { from: string; to: string } {
  const to = saoPauloDateKey(now);
  const floor = addDaysToDateKey(to, -MAX_WINDOW_DAYS);
  const from = lastWindowTo
    ? addDaysToDateKey(lastWindowTo, -OVERLAP_DAYS)
    : addDaysToDateKey(to, -FIRST_SYNC_DAYS);
  return { from: from < floor ? floor : from > to ? to : from, to };
}

/** CNJ → processId só quando há EXATAMENTE um processo (CNJ não é único no
 * banco — decisão D10); ambíguo fica sem vínculo para triagem humana. */
async function resolveProcesses(
  tenantId: string,
  numbers: string[],
  db: DbClient,
): Promise<Map<string, number>> {
  const unique = [...new Set(numbers)];
  if (!unique.length) return new Map();
  const rows = await db.process.findMany({
    where: { tenantId, processNumber: { in: unique } },
    select: { id: true, processNumber: true },
  });
  const grouped = new Map<string, number[]>();
  for (const row of rows) {
    if (!row.processNumber) continue;
    grouped.set(row.processNumber, [
      ...(grouped.get(row.processNumber) ?? []),
      row.id,
    ]);
  }
  const result = new Map<string, number>();
  for (const [number, ids] of grouped)
    if (ids.length === 1) result.set(number, ids[0]);
  return result;
}

export async function syncSijPublications(
  options: SyncOptions,
): Promise<SyncResult> {
  const db = options.db ?? prisma;
  const now = options.now ?? new Date();
  const { tenantId } = options;
  const config =
    options.config === undefined
      ? await getSijConfig(tenantId)
      : options.config;
  const counters = emptyCounters();

  if (!config) {
    return {
      runId: null,
      status: "SKIPPED",
      skippedReason: "NOT_CONFIGURED",
      windowFrom: null,
      windowTo: null,
      counters,
      errorCode: "NOT_CONFIGURED",
      errorMessage:
        "O monitoramento jurídico ainda não foi configurado para este escritório.",
    };
  }

  // Sincronização pausada pelo Admin (Configurações → SIJ): nada é buscado.
  if ((await getAutomationSwitches(tenantId)).syncPaused) {
    return {
      runId: null,
      status: "SKIPPED",
      skippedReason: "PAUSED",
      windowFrom: null,
      windowTo: null,
      counters,
      errorCode: "PAUSED",
      errorMessage:
        "A atualização do monitoramento está pausada em Configurações.",
    };
  }

  // OAB: sem ao menos uma OAB de advogado do escritório não há como atribuir as
  // publicações — a integração só funciona depois de cadastrá-la.
  const tenantOabs =
    options.oabs ?? (await getTenantOabSummary(db, tenantId)).oabs;
  if (tenantOabs.size === 0) {
    return {
      runId: null,
      status: "SKIPPED",
      skippedReason: "NO_OAB",
      windowFrom: null,
      windowTo: null,
      counters,
      errorCode: "NO_OAB",
      errorMessage:
        "Cadastre a OAB de ao menos um advogado (usuário ou parceiro) para usar o monitoramento jurídico.",
    };
  }

  // Execução abandonada (processo morreu no meio) não pode travar para sempre.
  await db.integrationSyncRun.updateMany({
    where: {
      tenantId,
      provider: SIJ_PROVIDER,
      status: "RUNNING",
      startedAt: { lt: new Date(now.getTime() - STALE_RUN_MS) },
    },
    data: {
      status: "FAILED",
      finishedAt: now,
      errorCode: "ABANDONED",
      errorMessage: "Execução interrompida antes de terminar.",
    },
  });

  const last = await db.integrationSyncRun.findFirst({
    where: lastSuccessfulRunWhere(tenantId),
    orderBy: { startedAt: "desc" },
    select: { windowTo: true },
  });
  const window = computeWindow(last?.windowTo ?? null, now);

  let runId: number;
  try {
    const run = await db.integrationSyncRun.create({
      data: {
        tenantId,
        provider: SIJ_PROVIDER,
        trigger: options.trigger,
        status: "RUNNING",
        startedAt: now,
        windowFrom: window.from,
        windowTo: window.to,
        triggeredById: options.actorId ?? null,
      },
      select: { id: true },
    });
    runId = run.id;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        runId: null,
        status: "SKIPPED",
        skippedReason: "RUNNING",
        windowFrom: window.from,
        windowTo: window.to,
        counters,
        errorCode: "RUNNING",
        errorMessage: "Já existe uma sincronização em andamento.",
      };
    }
    throw error;
  }

  const itemErrors: string[] = [];
  let fatal: { code: string; message: string } | null = null;

  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const response = await fetchSijCases(
        { dateFrom: window.from, dateTo: window.to, page, pageSize: PAGE_SIZE },
        config,
        { retryBaseMs: options.retryBaseMs },
      );
      await processPage(
        response.cases,
        counters,
        itemErrors,
        db,
        tenantId,
        tenantOabs,
      );
      if (!response.pagination.hasMore || response.cases.length === 0) break;
      if (page === MAX_PAGES) {
        itemErrors.push(
          `Limite de ${MAX_PAGES} páginas atingido — o restante entra na próxima execução.`,
        );
      }
    }
  } catch (error) {
    fatal =
      error instanceof SijApiError
        ? { code: error.code, message: error.message }
        : {
            code: "INTERNAL",
            message: "Erro interno durante a sincronização.",
          };
    if (!(error instanceof SijApiError)) {
      console.error("[sij-sync] erro interno:", error);
    }
  }

  const status: SyncResult["status"] = fatal
    ? "FAILED"
    : itemErrors.length
      ? "PARTIAL"
      : "OK";
  const errorMessage =
    [fatal?.message, ...itemErrors.slice(0, 5)].filter(Boolean).join(" | ") ||
    null;
  const errorCode = fatal?.code ?? (itemErrors.length ? "ITEM_ERRORS" : null);

  await db.integrationSyncRun.updateMany({
    where: { id: runId, tenantId },
    data: {
      status,
      finishedAt: new Date(),
      ...counters,
      errorCode,
      errorMessage: errorMessage?.slice(0, 1000) ?? null,
    },
  });
  await recordAudit(
    {
      actorId: options.actorId ?? null,
      tenantId,
      action: "SIJ_PUBLICATIONS_SYNC",
      entityType: "IntegrationSyncRun",
      entityId: runId,
      changes: { status, trigger: options.trigger, ...window, ...counters },
    },
    db,
  );
  // console.warn: next.config remove console.log em produção.
  console.warn(
    JSON.stringify({
      event: "SIJ_SYNC",
      tenantId,
      runId,
      status,
      errorCode,
      ...counters,
    }),
  );

  return {
    runId,
    status,
    windowFrom: window.from,
    windowTo: window.to,
    counters,
    errorCode,
    errorMessage,
  };
}

/** Grava um lote de itens crus do SIJ em UM escritório (filtro de OAB, upsert
 * idempotente, vínculo por CNJ, regras e valores). Exportada para a ingestão
 * central (A1). `failedIds` recebe o `externalId` de cada item que falhou ao
 * gravar, para a ingestão manter só esses pendentes. */
export async function processPage(
  rawItems: unknown[],
  counters: SyncCounters,
  itemErrors: string[],
  db: DbClient,
  tenantId: string,
  tenantOabs: ReadonlySet<NormalizedOab>,
  failedIds?: Set<string>,
  /** Retroativo: grava o histórico sem avisar responsável nem mover etapa por
   * regra (nada de notificação em massa por evento antigo). */
  options: { historical?: boolean } = {},
): Promise<void> {
  counters.fetched += rawItems.length;
  const items = [];
  /** A5.1B: OABs citadas por cada item (destino da distribuição). */
  const citedOabs = new Map<string, NormalizedOab[]>();
  for (const raw of rawItems) {
    const parsed = sijCaseItemSchema.safeParse(raw);
    const normalized = parsed.success ? normalizeSijItem(parsed.data) : null;
    // Só publicações que citam a OAB de um advogado DESTE escritório; sem OAB
    // identificável o item não é atribuído a ninguém (fail closed).
    const cited = parsed.success ? oabsOfSijItem(parsed.data) : null;
    if (!parsed.success || !cited || !itemMatchesOabs(cited, tenantOabs)) {
      counters.skipped++;
      continue;
    }
    if (!normalized) {
      counters.skipped++;
      continue;
    }
    citedOabs.set(normalized.externalId, [...cited]);
    items.push(normalized);
  }
  if (!items.length) return;
  // A5.1B: destino de cada OAB do escritório, uma vez por lote. Falha aqui
  // não derruba a gravação (a comunicação fica sem distribuição).
  const oabRoutes = await loadTenantOabRoutes(db, tenantId).catch((error) => {
    console.error("[distribuicao] falha ao ler destinos", tenantId, error);
    return new Map<NormalizedOab, OabRoute>();
  });

  const existing = await db.courtPublication.findMany({
    where: {
      tenantId,
      provider: SIJ_PROVIDER,
      externalId: { in: items.map((item) => item.externalId) },
    },
    select: {
      id: true,
      externalId: true,
      textHash: true,
      status: true,
      processId: true,
    },
  });
  const byExternal = new Map(existing.map((row) => [row.externalId, row]));
  const processes = await resolveProcesses(
    tenantId,
    items.map((item) => item.processNumber).filter((n): n is string => !!n),
    db,
  );
  const now = new Date();

  for (const item of items) {
    try {
      const current = byExternal.get(item.externalId);
      const processId = item.processNumber
        ? (processes.get(item.processNumber) ?? null)
        : null;

      if (!current) {
        // A5.1B: destino gravado só na criação (nunca reescrito depois).
        const route = routeFor(citedOabs.get(item.externalId) ?? [], oabRoutes);
        const created = await db.courtPublication.create({
          data: {
            ...route,
            tenantId,
            provider: item.provider,
            externalId: item.externalId,
            processNumber: item.processNumber,
            processId,
            status: processId ? "VINCULADA" : "NOVA",
            availableAt: item.availableAt,
            tribunal: item.tribunal,
            orgao: item.orgao,
            classe: item.classe,
            tipoComunicacao: item.tipoComunicacao,
            tipoDocumento: item.tipoDocumento,
            link: item.link,
            text: item.text,
            textHash: item.textHash,
            payload: item.payload,
            remoteViewed: item.remoteViewed,
            category: item.category,
            firstSeenAt: now,
            lastSeenAt: now,
          },
          select: {
            id: true,
            tenantId: true,
            processId: true,
            category: true,
            availableAt: true,
          },
        });
        counters.created++;
        if (processId && options.historical) {
          counters.linked++;
          await extractValuesForPublication(
            { ...created, text: item.text },
            db,
          );
        } else if (processId) {
          counters.linked++;
          // Feature-058.8 / A5: o advogado responsável pelo processo é
          // avisado na Central (nunca lança e não derruba o sync).
          await notifyResponsibleOfPublication(
            {
              id: created.id,
              tenantId: created.tenantId,
              processId: created.processId,
              availableAt: created.availableAt,
              category: created.category,
            },
            db,
          );
          const outcome = await applyRulesForPublication(created, db);
          counters.suggested += outcome.suggested;
          counters.applied += outcome.applied;
          // Valores citados no texto (A_CONFERIR — nunca confirmados sozinhos).
          await extractValuesForPublication(
            { ...created, text: item.text },
            db,
          );
        }
        continue;
      }

      const { textChanged, linked: linkNow } = await refreshSeenPublication(
        db,
        {
          id: current.id,
          tenantId,
          status: current.status,
          textHash: current.textHash,
        },
        item,
        processId,
        now,
      );
      if (textChanged) counters.updated++;
      if (linkNow && options.historical) {
        counters.linked++;
      } else if (linkNow) {
        counters.linked++;
        const outcome = await applyRulesForPublication(
          {
            id: current.id,
            tenantId,
            processId,
            category: item.category,
            availableAt: item.availableAt,
          },
          db,
        );
        counters.suggested += outcome.suggested;
        counters.applied += outcome.applied;
        await extractValuesForPublication(
          {
            id: current.id,
            tenantId,
            processId,
            text: item.text,
            availableAt: item.availableAt,
          },
          db,
        );
      }
    } catch (error) {
      // Item isolado: registra e segue (execução termina PARTIAL).
      console.error("[sij-sync] falha no item", item.externalId, error);
      itemErrors.push(`Falha ao gravar a publicação ${item.externalId}.`);
      failedIds?.add(item.externalId);
    }
  }

  // Etapa 3B (A4): "Processos identificados" só com os CNJs deste lote, já
  // gravados no escritório. Só banco local; uma falha aqui não derruba a
  // gravação das publicações (a lista refaz a varredura ao abrir).
  try {
    const { created } = await refreshDiscoveriesDetailed(
      tenantId,
      items.map((item) => item.processNumber),
      db,
    );
    // Etapa 3C (A5): só a sugestão criada AGORA, numa ingestão ao vivo, avisa.
    // Retroativo não avisa; a varredura da lista também não (é backfill).
    if (!options.historical && created.length) {
      await notifyDiscoveredProcesses(tenantId, created, db);
    }
  } catch (error) {
    console.error("[descoberta] falha ao atualizar", tenantId, error);
  }
}

/**
 * Publicação já existente vista de novo no SIJ: atualiza "visto em", o texto
 * (se mudou) e, se ainda estiver NOVA e houver processo, vincula.
 * Devolve se o texto mudou e se o vínculo aconteceu.
 */
export async function refreshSeenPublication(
  db: DbClient,
  current: {
    id: number;
    tenantId: string;
    status: string;
    textHash: string | null;
  },
  item: NormalizedPublication,
  processId: number | null,
  now: Date,
): Promise<{ textChanged: boolean; linked: boolean }> {
  const textChanged = current.textHash !== item.textHash;
  await db.courtPublication.updateMany({
    where: { id: current.id, tenantId: current.tenantId },
    data: {
      lastSeenAt: now,
      remoteViewed: item.remoteViewed,
      ...(textChanged
        ? {
            text: item.text,
            textHash: item.textHash,
            payload: item.payload,
            category: item.category,
          }
        : {}),
    },
  });
  if (current.status !== "NOVA" || processId === null) {
    return { textChanged, linked: false };
  }
  // BUG-005: o status lido acima pode estar velho (alguém triou durante o
  // sync). A condição `status: "NOVA"` vai no próprio UPDATE: se a pessoa
  // já decidiu, nada muda e o vínculo automático não acontece.
  const linked = await db.courtPublication.updateMany({
    where: { id: current.id, tenantId: current.tenantId, status: "NOVA" },
    data: { processId, status: "VINCULADA" },
  });
  return { textChanged, linked: linked.count === 1 };
}
