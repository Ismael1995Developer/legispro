/**
 * Bloco A1 / MJ-001 — ingestão central do SIJ (docs/monitoramento-juridico).
 *
 * Antes: o cron chamava `syncSijPublications` UMA VEZ POR ESCRITÓRIO, e cada
 * chamada relia a janela inteira da mesma conta do fornecedor (N× consumo).
 * Agora, por CONTA do fornecedor e por ciclo:
 *
 * 1. Elegibilidade antes de gastar: só há chamada se existir ao menos um
 *    escritório elegível (ACTIVE, sem `accessBlock`, módulos Processos + SIJ,
 *    sincronização não pausada) com OAB `ACTIVE` nesta conta.
 * 2. Leitura: janela a partir do checkpoint persistente, paginação completa
 *    (teto `MAX_PAGES`), retentativa com backoff do cliente, cada requisição
 *    HTTP contada (`apiCalls`).
 * 3. Preparação: cada item cru vai para `SijInboxItem` (plataforma, sem
 *    `tenantId`, nunca lido por rota de escritório). Upsert por
 *    (conta, externalId): repetir não duplica.
 * 4. Checkpoint: avança só se TODAS as páginas foram lidas e gravadas. Falha
 *    de rede ou teto de páginas = a próxima execução repete a janela.
 * 5. Distribuição: o item vai ao escritório cuja OAB ACTIVE ele cita. Item sem
 *    OAB = UNASSIGNED (nunca adivinhado); OAB ACTIVE em 2+ escritórios sem
 *    aprovação de compartilhamento = CONFLICT (não entrega a nenhum). A
 *    gravação usa o mesmo `processPage` da sincronização por escritório
 *    (filtro de OAB de novo, idempotência, "nunca desfaz triagem").
 * 6. Sem perda: item cuja gravação falhou fica PENDING e é tentado de novo na
 *    próxima execução, SEM nova chamada ao fornecedor (até `MAX_ATTEMPTS`).
 *
 * Concorrência: uma ingestão RUNNING por conta (índice único parcial); a
 * gravação em cada escritório pega a trava RUNNING de `IntegrationSyncRun`
 * daquele escritório, a mesma da sincronização antiga.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { getPlatformSijConfig, type SijConfig } from "./config";
import { fetchSijCases, SijApiError } from "./client";
import { sijCaseItemSchema } from "./schema";
import { hashText, normalizeSijItem, SIJ_PROVIDER } from "./normalize";
import { oabsOfSijItem, type NormalizedOab } from "./oab";
import {
  loadActiveOabIndex,
  platformSijAccountKey,
  type ActiveOabIndex,
} from "./monitored-oab";
import {
  isResourceEnabled,
  parseEntitlements,
} from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import {
  computeWindow,
  emptyCounters,
  MAX_PAGES,
  PAGE_SIZE,
  processPage,
  STALE_RUN_MS,
  type SyncCounters,
} from "@/lib/publicacoes/sync";
import { SYNC_PAUSED_SETTING } from "@/lib/publicacoes/rules";

type Db = typeof prisma;

/** Retenção da área de preparação: acima do teto de janela (90 dias). */
export const SIJ_INBOX_RETENTION_DAYS = 120;
/** Tentativas de gravação de um item antes de virar FAILED (alerta). */
export const MAX_ATTEMPTS = 5;
const DISTRIBUTE_BATCH = 500;

export interface SijAccount {
  key: string;
  config: SijConfig;
}

/** Contas do fornecedor a ler. Hoje: só a da plataforma (`SIJ_API_TOKEN`). */
export function getSijAccounts(): SijAccount[] {
  const config = getPlatformSijConfig();
  return config ? [{ key: platformSijAccountKey(), config }] : [];
}

export interface IngestMetrics {
  apiCalls: number;
  pages: number;
  itemsReceived: number;
  itemsNew: number;
  itemsChanged: number;
  itemsInvalid: number;
  itemsDelivered: number;
  itemsUnassigned: number;
  itemsConflict: number;
  itemsPending: number;
  tenantsDelivered: number;
}

export const emptyMetrics = (): IngestMetrics => ({
  apiCalls: 0,
  pages: 0,
  itemsReceived: 0,
  itemsNew: 0,
  itemsChanged: 0,
  itemsInvalid: 0,
  itemsDelivered: 0,
  itemsUnassigned: 0,
  itemsConflict: 0,
  itemsPending: 0,
  tenantsDelivered: 0,
});

export interface CentralSyncResult {
  runId: number | null;
  accountKey: string;
  status: "OK" | "PARTIAL" | "FAILED" | "SKIPPED";
  skippedReason?: "RUNNING" | "NOT_CONFIGURED" | "NO_ACTIVE_OAB";
  windowFrom: string | null;
  windowTo: string | null;
  checkpointAdvanced: boolean;
  metrics: IngestMetrics;
  /** Resultado por escritório (uso interno: o cron devolve só contagens). */
  tenants: TenantDelivery[];
  errorCode: string | null;
  errorMessage: string | null;
}

export interface TenantDelivery {
  tenantId: string;
  status: "OK" | "PARTIAL" | "BUSY";
  counters: SyncCounters;
}

/* ------------------------------ elegibilidade ----------------------------- */

/** Escritórios que podem RECEBER (e justificar consumo pago): ACTIVE, sem
 * bloqueio de acesso, com Processos + SIJ no plano e sem pausa. */
export async function eligibleSijTenants(
  db: Db,
  tenantIds: Iterable<string>,
): Promise<Set<string>> {
  const ids = [...new Set(tenantIds)];
  if (!ids.length) return new Set();
  const [tenants, paused] = await Promise.all([
    db.tenant.findMany({
      where: { id: { in: ids }, status: "ACTIVE", accessBlock: null },
      select: { id: true, entitlements: true },
    }),
    db.setting.findMany({
      where: { tenantId: { in: ids }, key: SYNC_PAUSED_SETTING, value: "true" },
      select: { tenantId: true },
    }),
  ]);
  const pausedIds = new Set(paused.map((p) => p.tenantId));
  const out = new Set<string>();
  for (const tenant of tenants) {
    const modules = parseEntitlements(tenant.entitlements);
    if (
      isResourceEnabled(modules, "processes") &&
      isResourceEnabled(modules, SIJ_RESOURCE) &&
      !pausedIds.has(tenant.id)
    ) {
      out.add(tenant.id);
    }
  }
  return out;
}

/** OABs que cada escritório elegível pode receber (ACTIVE, sem conflito). */
export function oabsByTenant(
  index: ActiveOabIndex,
  eligible: ReadonlySet<string>,
): Map<string, Set<NormalizedOab>> {
  const out = new Map<string, Set<NormalizedOab>>();
  for (const [oab, tenants] of index.holders) {
    if (index.conflicted.has(oab)) continue;
    for (const tenantId of tenants) {
      if (!eligible.has(tenantId)) continue;
      if (!out.has(tenantId)) out.set(tenantId, new Set());
      out.get(tenantId)!.add(oab);
    }
  }
  return out;
}

/* ------------------------------- preparação ------------------------------- */

/**
 * Grava o lote na área de preparação. `retro`: item novo entra já como
 * UNASSIGNED (motivo RETRO) e item já conhecido não é tocado. Assim o histórico
 * buscado para UM escritório não entra na fila normal dos outros (que não
 * pediram retroativo nem devem receber aviso de evento antigo).
 */
export async function stageItems(
  db: Db,
  accountKey: string,
  rawItems: unknown[],
  metrics: IngestMetrics,
  now: Date,
  options: { retro?: boolean } = {},
): Promise<string[]> {
  metrics.itemsReceived += rawItems.length;
  const rows: Array<{
    externalId: string;
    processNumber: string | null;
    oabKeys: string[];
    payload: Prisma.InputJsonValue;
    textHash: string;
    status: "PENDING" | "INVALID";
    statusReason: string | null;
  }> = [];
  for (const raw of rawItems) {
    const parsed = sijCaseItemSchema.safeParse(raw);
    const normalized = parsed.success ? normalizeSijItem(parsed.data) : null;
    const rawId =
      raw &&
      typeof raw === "object" &&
      typeof (raw as { id?: unknown }).id === "string"
        ? ((raw as { id: string }).id as string)
        : null;
    if (!parsed.success || !normalized) {
      metrics.itemsInvalid++;
      // Sem id não há como guardar sem risco de duplicar: só conta.
      if (rawId) {
        rows.push({
          externalId: rawId.slice(0, 200),
          processNumber: null,
          oabKeys: [],
          payload: raw as Prisma.InputJsonValue,
          textHash: hashText(JSON.stringify(raw)),
          status: "INVALID",
          statusReason: parsed.success ? "INVALID_DATE" : "SCHEMA",
        });
      }
      continue;
    }
    rows.push({
      externalId: normalized.externalId,
      processNumber: normalized.processNumber,
      oabKeys: [...oabsOfSijItem(parsed.data)].sort(),
      payload: raw as Prisma.InputJsonValue,
      textHash: normalized.textHash,
      status: "PENDING",
      statusReason: null,
    });
  }
  if (!rows.length) return [];

  // Item repetido na mesma página: o último vence (mesmo id = mesmo item).
  const byId = new Map(rows.map((row) => [row.externalId, row]));
  const existing = await db.sijInboxItem.findMany({
    where: { accountKey, externalId: { in: [...byId.keys()] } },
    select: { externalId: true, textHash: true },
  });
  const known = new Map(existing.map((e) => [e.externalId, e.textHash]));

  const fresh = [...byId.values()].filter((row) => !known.has(row.externalId));
  if (fresh.length) {
    const created = await db.sijInboxItem.createMany({
      data: fresh.map((row) => ({
        accountKey,
        ...row,
        ...(options.retro && row.status === "PENDING"
          ? { status: "UNASSIGNED", statusReason: "RETRO" }
          : {}),
        firstSeenAt: now,
        lastSeenAt: now,
      })),
      skipDuplicates: true,
    });
    metrics.itemsNew += created.count;
  }

  const ids = [...byId.keys()];
  if (options.retro) return ids;

  const unchanged: string[] = [];
  for (const row of byId.values()) {
    const hash = known.get(row.externalId);
    if (hash === undefined) continue;
    if (hash === row.textHash && row.status === "PENDING") {
      unchanged.push(row.externalId);
      continue;
    }
    if (hash !== row.textHash) metrics.itemsChanged++;
    await db.sijInboxItem.update({
      where: {
        accountKey_externalId: { accountKey, externalId: row.externalId },
      },
      data: {
        processNumber: row.processNumber,
        oabKeys: row.oabKeys,
        payload: row.payload,
        textHash: row.textHash,
        status: row.status,
        statusReason: row.statusReason,
        deliveryAttempts: 0,
        lastSeenAt: now,
      },
    });
  }
  if (unchanged.length) {
    // Visto de novo: volta para a fila (a entrega é idempotente e atualiza o
    // "visto em" e o vínculo por CNJ no escritório, como o sync antigo).
    await db.sijInboxItem.updateMany({
      where: { accountKey, externalId: { in: unchanged } },
      data: { status: "PENDING", deliveryAttempts: 0, lastSeenAt: now },
    });
  }
  return ids;
}

/* ------------------------------- distribuição ----------------------------- */

export interface DeliveryContext {
  db: Db;
  trigger: "CRON" | "MANUAL";
  /** Retroativo: sem aviso ao responsável nem regra automática. */
  historical?: boolean;
  actorId: number | null;
  windowFrom: string | null;
  windowTo: string | null;
  centralRunId: number;
  now: Date;
}

/** Grava um lote num escritório sob a trava RUNNING dele. Devolve os
 * `externalId` que falharam (todos, se o escritório estiver ocupado). */
async function deliverToTenant(
  ctx: DeliveryContext,
  tenantId: string,
  tenantOabs: ReadonlySet<NormalizedOab>,
  payloads: Array<{ externalId: string; payload: unknown }>,
): Promise<{ delivery: TenantDelivery; failed: Set<string> }> {
  const { db } = ctx;
  const counters = emptyCounters();
  const failed = new Set<string>();
  await db.integrationSyncRun.updateMany({
    where: {
      tenantId,
      provider: SIJ_PROVIDER,
      status: "RUNNING",
      startedAt: { lt: new Date(ctx.now.getTime() - STALE_RUN_MS) },
    },
    data: {
      status: "FAILED",
      finishedAt: ctx.now,
      errorCode: "ABANDONED",
      errorMessage: "Execução interrompida antes de terminar.",
    },
  });
  let runId: number;
  try {
    runId = (
      await db.integrationSyncRun.create({
        data: {
          tenantId,
          provider: SIJ_PROVIDER,
          trigger: ctx.trigger,
          status: "RUNNING",
          startedAt: new Date(),
          windowFrom: ctx.windowFrom,
          windowTo: ctx.windowTo,
          triggeredById: ctx.actorId,
        },
        select: { id: true },
      })
    ).id;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      for (const p of payloads) failed.add(p.externalId);
      return { delivery: { tenantId, status: "BUSY", counters }, failed };
    }
    throw error;
  }

  const itemErrors: string[] = [];
  try {
    for (let i = 0; i < payloads.length; i += DISTRIBUTE_BATCH) {
      const chunk = payloads.slice(i, i + DISTRIBUTE_BATCH);
      await processPage(
        chunk.map((p) => p.payload),
        counters,
        itemErrors,
        db,
        tenantId,
        tenantOabs,
        failed,
        { historical: ctx.historical === true },
      );
    }
  } catch (error) {
    // Falha fora do item (consulta do lote): nada deste lote conta como
    // entregue; volta tudo para PENDING.
    console.error(
      "[sij-central] falha ao gravar no escritório",
      tenantId,
      error,
    );
    for (const p of payloads) failed.add(p.externalId);
    itemErrors.push("Falha ao gravar o lote do escritório.");
  }
  const status = itemErrors.length ? "PARTIAL" : "OK";
  await db.integrationSyncRun.updateMany({
    where: { id: runId, tenantId },
    data: {
      status,
      finishedAt: new Date(),
      ...counters,
      errorCode: itemErrors.length ? "ITEM_ERRORS" : null,
      errorMessage: itemErrors.slice(0, 5).join(" | ").slice(0, 1000) || null,
    },
  });
  await recordAudit(
    {
      actorId: ctx.actorId,
      tenantId,
      action: "SIJ_PUBLICATIONS_SYNC",
      entityType: "IntegrationSyncRun",
      entityId: runId,
      changes: {
        status,
        trigger: ctx.trigger,
        central: true,
        from: ctx.windowFrom,
        to: ctx.windowTo,
        ...counters,
      },
    },
    db,
  );
  return { delivery: { tenantId, status, counters }, failed };
}

interface InboxRow {
  id: number;
  externalId: string;
  oabKeys: string[];
  payload: Prisma.JsonValue;
  status: string;
}

type Outcome =
  | { status: "DELIVERED"; reason: string | null; tenants: number }
  | { status: "UNASSIGNED" | "CONFLICT"; reason: string; tenants: 0 }
  | { status: "PENDING" };

/** Decide destino de cada item e grava. Devolve o resultado por escritório. */
export async function distributeRows(
  ctx: DeliveryContext,
  rows: InboxRow[],
  index: ActiveOabIndex,
  eligible: ReadonlySet<string>,
  metrics: IngestMetrics,
  deliveredTenants: Set<string>,
  options: { onlyTenantId?: string } = {},
): Promise<TenantDelivery[]> {
  const tenantOabs = oabsByTenant(index, eligible);
  const targets = new Map<number, Set<string>>();
  const byTenant = new Map<string, InboxRow[]>();
  const preOutcome = new Map<number, Outcome>();

  for (const row of rows) {
    const set = new Set<string>();
    let conflict = false;
    let ineligible = false;
    for (const oab of row.oabKeys) {
      if (index.conflicted.has(oab)) {
        conflict = true;
        continue;
      }
      for (const tenantId of index.holders.get(oab) ?? []) {
        if (options.onlyTenantId && tenantId !== options.onlyTenantId) continue;
        if (eligible.has(tenantId)) set.add(tenantId);
        else ineligible = true;
      }
    }
    if (set.size === 0) {
      preOutcome.set(
        row.id,
        row.oabKeys.length === 0
          ? { status: "UNASSIGNED", reason: "NO_OAB", tenants: 0 }
          : conflict
            ? { status: "CONFLICT", reason: "OAB_CONFLICT", tenants: 0 }
            : {
                status: "UNASSIGNED",
                reason: ineligible ? "TENANT_NOT_ELIGIBLE" : "NO_ACTIVE_OAB",
                tenants: 0,
              },
      );
      continue;
    }
    targets.set(row.id, set);
    for (const tenantId of set) {
      if (!byTenant.has(tenantId)) byTenant.set(tenantId, []);
      byTenant.get(tenantId)!.push(row);
    }
    preOutcome.set(row.id, {
      status: "DELIVERED",
      reason: conflict ? "PARTIAL_CONFLICT" : null,
      tenants: set.size,
    });
  }

  const failedByTenant = new Map<string, Set<string>>();
  const deliveries: TenantDelivery[] = [];
  for (const [tenantId, tenantRows] of byTenant) {
    const { delivery, failed } = await deliverToTenant(
      ctx,
      tenantId,
      tenantOabs.get(tenantId) ?? new Set(),
      tenantRows.map((r) => ({ externalId: r.externalId, payload: r.payload })),
    );
    deliveries.push(delivery);
    failedByTenant.set(tenantId, failed);
    if (delivery.status !== "BUSY") deliveredTenants.add(tenantId);
  }

  // Resultado final por item: qualquer escritório com falha = PENDING.
  const groups = new Map<string, number[]>();
  const pendingIds: number[] = [];
  for (const row of rows) {
    let outcome = preOutcome.get(row.id)!;
    for (const tenantId of targets.get(row.id) ?? []) {
      if (failedByTenant.get(tenantId)?.has(row.externalId)) {
        outcome = { status: "PENDING" };
        break;
      }
    }
    if (outcome.status === "PENDING") {
      pendingIds.push(row.id);
      metrics.itemsPending++;
      continue;
    }
    if (outcome.status === "DELIVERED") metrics.itemsDelivered++;
    else if (outcome.status === "CONFLICT") metrics.itemsConflict++;
    else metrics.itemsUnassigned++;
    // Redistribuição de UM escritório só promove UNASSIGNED/CONFLICT a
    // DELIVERED; não mexe em item PENDING de outro escritório nem rebaixa nada.
    if (
      options.onlyTenantId &&
      (outcome.status !== "DELIVERED" ||
        (row.status !== "UNASSIGNED" && row.status !== "CONFLICT"))
    )
      continue;
    const key = JSON.stringify([
      outcome.status,
      outcome.reason,
      outcome.tenants,
    ]);
    groups.set(key, [...(groups.get(key) ?? []), row.id]);
  }
  for (const [key, ids] of groups) {
    const [status, reason, tenants] = JSON.parse(key) as [
      string,
      string | null,
      number,
    ];
    await ctx.db.sijInboxItem.updateMany({
      where: { id: { in: ids } },
      data: {
        status,
        statusReason: reason,
        distributedAt: ctx.now,
        ...(options.onlyTenantId ? {} : { deliveredTenants: tenants }),
      },
    });
  }
  if (pendingIds.length) {
    await ctx.db.sijInboxItem.updateMany({
      where: { id: { in: pendingIds } },
      // Volta para a fila da ingestão, que regrava em TODOS os destinos
      // (idempotente) sem chamar o fornecedor.
      data: {
        status: "PENDING",
        deliveryAttempts: { increment: 1 },
        statusReason: "DELIVERY_FAILED",
      },
    });
    await ctx.db.sijInboxItem.updateMany({
      where: {
        id: { in: pendingIds },
        status: "PENDING",
        deliveryAttempts: { gte: MAX_ATTEMPTS },
      },
      data: { status: "FAILED" },
    });
  }
  return deliveries;
}

export const INBOX_SELECT = {
  id: true,
  externalId: true,
  oabKeys: true,
  payload: true,
  status: true,
} as const;

/** Toda a fila PENDING da conta, em lotes (a deste ciclo e a que sobrou). */
async function distributePending(
  ctx: DeliveryContext,
  accountKey: string,
  index: ActiveOabIndex,
  eligible: ReadonlySet<string>,
  metrics: IngestMetrics,
): Promise<TenantDelivery[]> {
  const deliveredTenants = new Set<string>();
  const all: TenantDelivery[] = [];
  let cursor = 0;
  for (;;) {
    const rows = await ctx.db.sijInboxItem.findMany({
      where: { accountKey, status: "PENDING", id: { gt: cursor } },
      orderBy: { id: "asc" },
      take: DISTRIBUTE_BATCH,
      select: INBOX_SELECT,
    });
    if (!rows.length) break;
    cursor = rows[rows.length - 1]!.id;
    all.push(
      ...(await distributeRows(
        ctx,
        rows,
        index,
        eligible,
        metrics,
        deliveredTenants,
      )),
    );
    if (rows.length < DISTRIBUTE_BATCH) break;
  }
  metrics.tenantsDelivered = deliveredTenants.size;
  return mergeDeliveries(all);
}

function mergeDeliveries(list: TenantDelivery[]): TenantDelivery[] {
  const out = new Map<string, TenantDelivery>();
  for (const d of list) {
    const prev = out.get(d.tenantId);
    if (!prev) {
      out.set(d.tenantId, { ...d, counters: { ...d.counters } });
      continue;
    }
    for (const k of Object.keys(d.counters) as Array<keyof SyncCounters>)
      prev.counters[k] += d.counters[k];
    if (d.status !== "OK") prev.status = d.status;
  }
  return [...out.values()];
}

/* -------------------------------- execução -------------------------------- */

export async function abandonStale(db: Db, accountKey: string, now: Date) {
  await db.sijIngestRun.updateMany({
    where: {
      accountKey,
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
}

export async function startRun(
  db: Db,
  data: {
    accountKey: string;
    trigger: "CRON" | "MANUAL" | "REDISTRIBUTE" | "RETRO";
    now: Date;
    windowFrom: string | null;
    windowTo: string | null;
    actorId: number | null;
  },
): Promise<number | null> {
  try {
    const run = await db.sijIngestRun.create({
      data: {
        accountKey: data.accountKey,
        trigger: data.trigger,
        status: "RUNNING",
        startedAt: data.now,
        windowFrom: data.windowFrom,
        windowTo: data.windowTo,
        triggeredById: data.actorId,
      },
      select: { id: true },
    });
    return run.id;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return null;
    }
    throw error;
  }
}

function skipped(
  accountKey: string,
  reason: NonNullable<CentralSyncResult["skippedReason"]>,
  message: string,
  window: { from: string; to: string } | null = null,
): CentralSyncResult {
  return {
    runId: null,
    accountKey,
    status: "SKIPPED",
    skippedReason: reason,
    windowFrom: window?.from ?? null,
    windowTo: window?.to ?? null,
    checkpointAdvanced: false,
    metrics: emptyMetrics(),
    tenants: [],
    errorCode: reason,
    errorMessage: message,
  };
}

export interface CentralSyncOptions {
  trigger: "CRON" | "MANUAL";
  actorId?: number | null;
  db?: Db;
  /** Injetável nos testes. `undefined` = conta da plataforma. */
  account?: SijAccount | null;
  now?: Date;
  retryBaseMs?: number;
}

export async function runCentralSijSync(
  options: CentralSyncOptions,
): Promise<CentralSyncResult> {
  const db = options.db ?? prisma;
  const now = options.now ?? new Date();
  const startedMs = Date.now();
  const account =
    options.account === undefined
      ? (getSijAccounts()[0] ?? null)
      : options.account;
  if (!account) {
    return skipped(
      platformSijAccountKey(),
      "NOT_CONFIGURED",
      "Token do SIJ da plataforma não configurado.",
    );
  }

  await abandonStale(db, account.key, now);

  // 1. Elegibilidade ANTES de qualquer chamada paga.
  const index = await loadActiveOabIndex(db, account.key);
  const holders = new Set([...index.holders.values()].flat());
  const eligible = await eligibleSijTenants(db, holders);
  if (oabsByTenant(index, eligible).size === 0) {
    return skipped(
      account.key,
      "NO_ACTIVE_OAB",
      "Nenhum escritório elegível com OAB ativa nesta conta do SIJ.",
    );
  }

  const checkpoint = await db.sijIngestCheckpoint.findUnique({
    where: { accountKey: account.key },
    select: { windowTo: true },
  });
  const window = computeWindow(checkpoint?.windowTo ?? null, now);
  const actorId = options.actorId ?? null;
  const runId = await startRun(db, {
    accountKey: account.key,
    trigger: options.trigger,
    now,
    windowFrom: window.from,
    windowTo: window.to,
    actorId,
  });
  if (runId === null) {
    return skipped(
      account.key,
      "RUNNING",
      "Já existe uma ingestão do SIJ em andamento.",
      window,
    );
  }

  const metrics = emptyMetrics();
  const notes: string[] = [];
  let fatal: { code: string; message: string } | null = null;
  let fetchComplete = false;

  // 2–3. Leitura completa da janela + preparação.
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const response = await fetchSijCases(
        { dateFrom: window.from, dateTo: window.to, page, pageSize: PAGE_SIZE },
        account.config,
        {
          retryBaseMs: options.retryBaseMs,
          onAttempt: () => {
            metrics.apiCalls++;
          },
        },
      );
      metrics.pages++;
      await stageItems(db, account.key, response.cases, metrics, now);
      if (!response.pagination.hasMore || response.cases.length === 0) {
        fetchComplete = true;
        break;
      }
      if (page === MAX_PAGES) {
        notes.push(
          `Limite de ${MAX_PAGES} páginas atingido — a janela será lida de novo na próxima execução.`,
        );
      }
    }
  } catch (error) {
    fatal =
      error instanceof SijApiError
        ? { code: error.code, message: error.message }
        : { code: "INTERNAL", message: "Erro interno durante a ingestão." };
    if (!(error instanceof SijApiError)) {
      console.error("[sij-central] erro interno:", error);
    }
  }

  // 4. Checkpoint: só com a janela inteira gravada.
  if (fetchComplete && !fatal) {
    await db.sijIngestCheckpoint.upsert({
      where: { accountKey: account.key },
      create: { accountKey: account.key, windowTo: window.to, runId },
      update: { windowTo: window.to, runId },
    });
  }

  // 5–6. Distribuição do que estiver PENDING (desta leitura e de antes),
  // mesmo com a leitura incompleta: o que já chegou não espera.
  let tenants: TenantDelivery[] = [];
  try {
    tenants = await distributePending(
      {
        db,
        trigger: options.trigger,
        actorId,
        windowFrom: window.from,
        windowTo: window.to,
        centralRunId: runId,
        now,
      },
      account.key,
      index,
      eligible,
      metrics,
    );
  } catch (error) {
    console.error("[sij-central] falha na distribuição:", error);
    fatal ??= { code: "INTERNAL", message: "Erro interno na distribuição." };
  }
  if (metrics.itemsPending > 0) {
    notes.push(
      `${metrics.itemsPending} comunicação(ões) aguardando nova tentativa de gravação.`,
    );
  }

  const status: CentralSyncResult["status"] = fatal
    ? "FAILED"
    : !fetchComplete || notes.length
      ? "PARTIAL"
      : "OK";
  const errorCode =
    fatal?.code ??
    (!fetchComplete
      ? "PAGE_LIMIT"
      : metrics.itemsPending
        ? "PENDING_ITEMS"
        : null);
  const errorMessage =
    [fatal?.message, ...notes].filter(Boolean).join(" | ").slice(0, 1000) ||
    null;

  await db.sijIngestRun.update({
    where: { id: runId },
    data: {
      status,
      finishedAt: new Date(),
      durationMs: Date.now() - startedMs,
      ...metrics,
      errorCode,
      errorMessage,
    },
  });
  await pruneInbox(db, now);
  // Só números: nada de conteúdo jurídico, OAB ou nome no log.
  console.warn(
    JSON.stringify({
      event: "SIJ_CENTRAL_SYNC",
      accountKey: account.key,
      runId,
      status,
      errorCode,
      ...metrics,
    }),
  );

  return {
    runId,
    accountKey: account.key,
    status,
    windowFrom: window.from,
    windowTo: window.to,
    checkpointAdvanced: fetchComplete && !fatal,
    metrics,
    tenants,
    errorCode,
    errorMessage,
  };
}

/**
 * Redistribuição para UM escritório a partir da área de preparação, SEM chamar
 * o fornecedor: depois de a plataforma ativar uma OAB, ou pelo botão
 * "Sincronizar" do escritório. Só itens dentro da retenção que citam OAB ACTIVE
 * (sem conflito) do escritório. Idempotente.
 */
export async function redistributeSijForTenant(options: {
  tenantId: string;
  actorId?: number | null;
  trigger?: "CRON" | "MANUAL";
  db?: Db;
  accountKey?: string;
  now?: Date;
}): Promise<CentralSyncResult> {
  const db = options.db ?? prisma;
  const now = options.now ?? new Date();
  const accountKey = options.accountKey ?? platformSijAccountKey();
  const index = await loadActiveOabIndex(db, accountKey);
  const eligible = await eligibleSijTenants(db, [options.tenantId]);
  const own = oabsByTenant(index, eligible).get(options.tenantId);
  if (!own || own.size === 0) {
    return skipped(
      accountKey,
      "NO_ACTIVE_OAB",
      "Este escritório não tem OAB ativa no SIJ ou não está elegível.",
    );
  }
  await abandonStale(db, accountKey, now);
  const actorId = options.actorId ?? null;
  const runId = await startRun(db, {
    accountKey,
    trigger: "REDISTRIBUTE",
    now,
    windowFrom: null,
    windowTo: null,
    actorId,
  });
  if (runId === null) {
    return skipped(
      accountKey,
      "RUNNING",
      "Já existe uma ingestão do SIJ em andamento.",
    );
  }
  const startedMs = Date.now();
  const metrics = emptyMetrics();
  const deliveredTenants = new Set<string>();
  const all: TenantDelivery[] = [];
  let fatal: { code: string; message: string } | null = null;
  const since = new Date(now.getTime() - SIJ_INBOX_RETENTION_DAYS * 86_400_000);
  try {
    let cursor = 0;
    for (;;) {
      const rows = await db.sijInboxItem.findMany({
        where: {
          accountKey,
          id: { gt: cursor },
          status: { not: "INVALID" },
          lastSeenAt: { gte: since },
          oabKeys: { hasSome: [...own] },
        },
        orderBy: { id: "asc" },
        take: DISTRIBUTE_BATCH,
        select: INBOX_SELECT,
      });
      if (!rows.length) break;
      cursor = rows[rows.length - 1]!.id;
      all.push(
        ...(await distributeRows(
          {
            db,
            trigger: options.trigger ?? "MANUAL",
            actorId,
            windowFrom: null,
            windowTo: null,
            centralRunId: runId,
            now,
          },
          rows,
          index,
          eligible,
          metrics,
          deliveredTenants,
          { onlyTenantId: options.tenantId },
        )),
      );
      if (rows.length < DISTRIBUTE_BATCH) break;
    }
  } catch (error) {
    console.error("[sij-central] falha na redistribuição:", error);
    fatal = { code: "INTERNAL", message: "Erro interno na redistribuição." };
  }
  metrics.tenantsDelivered = deliveredTenants.size;
  const status = fatal ? "FAILED" : metrics.itemsPending ? "PARTIAL" : "OK";
  const errorCode =
    fatal?.code ?? (metrics.itemsPending ? "PENDING_ITEMS" : null);
  await db.sijIngestRun.update({
    where: { id: runId },
    data: {
      status,
      finishedAt: new Date(),
      durationMs: Date.now() - startedMs,
      ...metrics,
      errorCode,
      errorMessage: fatal?.message ?? null,
    },
  });
  return {
    runId,
    accountKey,
    status,
    windowFrom: null,
    windowTo: null,
    checkpointAdvanced: false,
    metrics,
    tenants: mergeDeliveries(all),
    errorCode,
    errorMessage: fatal?.message ?? null,
  };
}

/** Apaga da área de preparação o que passou da retenção (LGPD: texto de
 * comunicação não fica guardado na plataforma além do necessário). */
export async function pruneInbox(db: Db, now: Date): Promise<number> {
  const limit = new Date(now.getTime() - SIJ_INBOX_RETENTION_DAYS * 86_400_000);
  const { count } = await db.sijInboxItem.deleteMany({
    where: { lastSeenAt: { lt: limit } },
  });
  return count;
}
