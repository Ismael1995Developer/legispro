/**
 * Busca retroativa do SIJ (docs/monitoramento-juridico/ONBOARDING.md).
 *
 * - Só roda com a OAB ACTIVE (pedido ACTIVATED) e o escritório elegível; o uso
 *   precisa estar QUEUED (gratuito liberado pela ativação, pago pela
 *   confirmação de pagamento da LeadForge).
 * - Janela de N meses em fatias de 30 dias; cada fatia lida por inteiro
 *   (paginação) avança o `checkpoint`. Falha retoma da fatia seguinte ao
 *   checkpoint, sem reler o que já foi gravado.
 * - Usa a trava e a medição da ingestão central (`SijIngestRun`, trigger
 *   RETRO): não corre junto com o ciclo normal da mesma conta.
 * - Item novo entra na área de preparação como UNASSIGNED (motivo RETRO) e é
 *   entregue SÓ ao escritório que pediu, em modo histórico: sem aviso ao
 *   responsável e sem regra automática (nada de notificação em massa).
 * - Deduplicação: a mesma da ingestão (por conta + id do item e, no
 *   escritório, por publicação).
 */
import { prisma } from "@/lib/prisma";
import { addDaysToDateKey, saoPauloDateKey } from "@/lib/datas";
import { fetchSijCases, SijApiError } from "./client";
import {
  abandonStale,
  distributeRows,
  eligibleSijTenants,
  emptyMetrics,
  getSijAccounts,
  INBOX_SELECT,
  oabsByTenant,
  stageItems,
  startRun,
  type SijAccount,
} from "./central-sync";
import { loadActiveOabIndex, oabKey } from "./monitored-oab";
import { MAX_PAGES, PAGE_SIZE } from "@/lib/publicacoes/sync";
import { notifyMonitoringFailure } from "@/lib/notificacoes/juridicas";

type Db = typeof prisma;
const SLICE_DAYS = 30;
const MAX_FAILURES = 5;

export interface RetroSummary {
  apiCalls: number;
  pages: number;
  itemsReceived: number;
  delivered: number;
  created: number;
  linked: number;
  slicesDone: number;
  slicesTotal: number;
  /** Data mais antiga entregue: mostra se o fornecedor cobre o período. */
  oldestDelivered: string | null;
  failures: number;
  lastError: string | null;
}

const emptySummary = (): RetroSummary => ({
  apiCalls: 0,
  pages: 0,
  itemsReceived: 0,
  delivered: 0,
  created: 0,
  linked: 0,
  slicesDone: 0,
  slicesTotal: 0,
  oldestDelivered: null,
  failures: 0,
  lastError: null,
});

/** [from, to] de N meses terminando hoje (fuso de São Paulo). */
export function retroWindow(months: number, now: Date) {
  const to = saoPauloDateKey(now);
  const [y, m, d] = to.split("-").map(Number) as [number, number, number];
  const start = new Date(Date.UTC(y, m - 1 - months, d));
  return { from: start.toISOString().slice(0, 10), to };
}

/** Fatias de até 30 dias a partir do dia seguinte ao checkpoint. */
export function retroSlices(
  window: { from: string; to: string },
  checkpoint: string | null,
): Array<{ from: string; to: string }> {
  const slices: Array<{ from: string; to: string }> = [];
  let from = checkpoint ? addDaysToDateKey(checkpoint, 1) : window.from;
  while (from <= window.to) {
    const end = addDaysToDateKey(from, SLICE_DAYS - 1);
    const to = end > window.to ? window.to : end;
    slices.push({ from, to });
    from = addDaysToDateKey(to, 1);
  }
  return slices;
}

export async function runNextSijRetro(
  deps: {
    db?: Db;
    account?: SijAccount | null;
    now?: Date;
    retryBaseMs?: number;
  } = {},
): Promise<{ status: string; usageId?: number; summary?: RetroSummary }> {
  const db = deps.db ?? prisma;
  const now = deps.now ?? new Date();
  const account =
    deps.account === undefined ? (getSijAccounts()[0] ?? null) : deps.account;
  if (!account) return { status: "NOT_CONFIGURED" };

  // RUNNING esquecido (processo morreu) volta para a fila.
  await db.sijRetroUsage.updateMany({
    where: {
      status: "RUNNING",
      startedAt: { lt: new Date(now.getTime() - 30 * 60_000) },
    },
    data: { status: "QUEUED" },
  });
  const next = await db.sijRetroUsage.findFirst({
    where: { status: "QUEUED" },
    orderBy: { id: "asc" },
    select: {
      id: true,
      tenantId: true,
      months: true,
      checkpoint: true,
      windowFrom: true,
      windowTo: true,
      summary: true,
      activationRequest: {
        select: {
          status: true,
          monitoredOab: {
            select: {
              uf: true,
              number: true,
              sijStatus: true,
              sijAccountKey: true,
            },
          },
        },
      },
    },
  });
  if (!next) return { status: "IDLE" };
  const oab = next.activationRequest.monitoredOab;
  if (
    next.activationRequest.status !== "ACTIVATED" ||
    oab.sijStatus !== "ACTIVE" ||
    (oab.sijAccountKey ?? account.key) !== account.key
  ) {
    await db.sijRetroUsage.update({
      where: { id: next.id },
      data: { status: "WAITING_ACTIVATION" },
    });
    return { status: "WAITING_ACTIVATION", usageId: next.id };
  }
  const eligible = await eligibleSijTenants(db, [next.tenantId]);
  if (!eligible.has(next.tenantId)) {
    return { status: "TENANT_NOT_ELIGIBLE", usageId: next.id };
  }
  const claimed = await db.sijRetroUsage.updateMany({
    where: { id: next.id, status: "QUEUED" },
    data: { status: "RUNNING", startedAt: now },
  });
  if (claimed.count === 0) return { status: "SKIPPED" };

  await abandonStale(db, account.key, now);
  const runId = await startRun(db, {
    accountKey: account.key,
    trigger: "RETRO",
    now,
    windowFrom: null,
    windowTo: null,
    actorId: null,
  });
  if (runId === null) {
    // Ciclo normal em andamento: tenta no próximo cron.
    await db.sijRetroUsage.update({
      where: { id: next.id },
      data: { status: "QUEUED" },
    });
    return { status: "BUSY", usageId: next.id };
  }

  const summary: RetroSummary = {
    ...emptySummary(),
    ...((next.summary as Partial<RetroSummary> | null) ?? {}),
  };
  const window =
    next.windowFrom && next.windowTo
      ? { from: next.windowFrom, to: next.windowTo }
      : retroWindow(next.months, now);
  const slices = retroSlices(window, next.checkpoint);
  summary.slicesTotal = summary.slicesDone + slices.length;
  const metrics = emptyMetrics();
  const key = oabKey(oab);
  let checkpoint = next.checkpoint;
  let error: string | null = null;
  const startedMs = Date.now();

  try {
    const index = await loadActiveOabIndex(db, account.key);
    const own = oabsByTenant(index, eligible).get(next.tenantId);
    for (const slice of slices) {
      const sliceIds = new Set<string>();
      let complete = false;
      for (let page = 1; page <= MAX_PAGES; page++) {
        const response = await fetchSijCases(
          { dateFrom: slice.from, dateTo: slice.to, page, pageSize: PAGE_SIZE },
          account.config,
          {
            retryBaseMs: deps.retryBaseMs,
            onAttempt: () => metrics.apiCalls++,
          },
        );
        metrics.pages++;
        for (const id of await stageItems(
          db,
          account.key,
          response.cases,
          metrics,
          now,
          { retro: true },
        )) {
          sliceIds.add(id);
        }
        if (!response.pagination.hasMore || response.cases.length === 0) {
          complete = true;
          break;
        }
      }
      if (!complete) throw new Error("PAGE_LIMIT");
      if (own?.has(key) && sliceIds.size) {
        const rows = await db.sijInboxItem.findMany({
          where: {
            accountKey: account.key,
            externalId: { in: [...sliceIds] },
            oabKeys: { has: key },
          },
          select: INBOX_SELECT,
        });
        const deliveries = await distributeRows(
          {
            db,
            trigger: "MANUAL",
            historical: true,
            actorId: null,
            windowFrom: slice.from,
            windowTo: slice.to,
            centralRunId: runId,
            now,
          },
          rows,
          index,
          eligible,
          metrics,
          new Set(),
          { onlyTenantId: next.tenantId },
        );
        for (const d of deliveries) {
          summary.created += d.counters.created;
          summary.linked += d.counters.linked;
        }
        if (rows.length) {
          const oldest = rows
            .map((r) =>
              String(
                (r.payload as { dataDisponibilizacao?: string })
                  ?.dataDisponibilizacao ?? "",
              ).slice(0, 10),
            )
            .filter(Boolean)
            .sort()[0];
          if (
            oldest &&
            (!summary.oldestDelivered || oldest < summary.oldestDelivered)
          ) {
            summary.oldestDelivered = oldest;
          }
        }
      }
      checkpoint = slice.to;
      summary.slicesDone++;
      await db.sijRetroUsage.update({
        where: { id: next.id },
        data: {
          checkpoint,
          windowFrom: window.from,
          windowTo: window.to,
          summary: {
            ...summary,
            apiCalls: summary.apiCalls + metrics.apiCalls,
          },
        },
      });
    }
  } catch (caught) {
    error =
      caught instanceof SijApiError
        ? caught.code
        : caught instanceof Error && caught.message === "PAGE_LIMIT"
          ? "PAGE_LIMIT"
          : "INTERNAL";
    if (error === "INTERNAL") console.error("[sij-retro] erro:", caught);
  }

  summary.apiCalls += metrics.apiCalls;
  summary.pages += metrics.pages;
  summary.itemsReceived += metrics.itemsReceived;
  summary.delivered += metrics.itemsDelivered;
  if (error) {
    summary.failures++;
    summary.lastError = error;
  }
  const status = !error
    ? "DONE"
    : summary.failures >= MAX_FAILURES
      ? "FAILED"
      : "QUEUED";
  await db.sijRetroUsage.update({
    where: { id: next.id },
    data: {
      status,
      checkpoint,
      windowFrom: window.from,
      windowTo: window.to,
      summary: summary as object,
      ...(status === "DONE" || status === "FAILED"
        ? { finishedAt: new Date() }
        : {}),
    },
  });
  await db.sijIngestRun.update({
    where: { id: runId },
    data: {
      status: error ? "FAILED" : "OK",
      finishedAt: new Date(),
      durationMs: Date.now() - startedMs,
      windowFrom: window.from,
      windowTo: window.to,
      ...metrics,
      errorCode: error,
    },
  });
  // Etapa 3C (A5): retroativo que esgotou as tentativas é falha relevante;
  // os administradores são avisados uma vez, sem detalhe técnico.
  if (status === "FAILED") {
    await notifyMonitoringFailure(
      {
        tenantId: next.tenantId,
        sourceKey: `retro-failed:${next.id}`,
        title: "Busca de comunicações anteriores não concluída",
        body: `A busca das comunicações anteriores da OAB ${oab.uf} ${oab.number} parou depois de várias tentativas. As comunicações novas continuam chegando normalmente. Fale com o suporte.`,
      },
      db,
    );
  }
  return { status, usageId: next.id, summary };
}
