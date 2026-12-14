/**
 * A6.1 (Feature-068) — contrato v1 de consumo dos provedores jurídicos
 * (docs/monitoramento-juridico/LEADFORGE-CONTRACT.md → "Consumo dos provedores").
 *
 * Funções PURAS: recebem linhas já lidas do banco e devolvem só números, datas
 * e códigos fechados. Regras:
 *
 * - O total de chamadas vem SÓ de `SijIngestRun` (uma linha por execução da
 *   conta). O retroativo já está lá (gatilho RETRO): nunca somar
 *   `SijRetroUsage.summary` ao total.
 * - Chamada não contada nunca vira zero: o dia sai PARTIAL (há um mínimo
 *   conhecido) ou UNAVAILABLE (`calls: null`).
 * - Chamada da conta é compartilhada entre escritórios e não é rateada aqui.
 */
import { addDaysToDateKey, dateKeyInSaoPaulo } from "@/lib/dashboard/date";

export const USAGE_CONTRACT_VERSION = 1;
export const USAGE_MAX_DAYS = 92;

export type UsageMeasurement = "MEASURED" | "PARTIAL" | "UNAVAILABLE";

export const USAGE_REASONS = [
  /** Sincronização antiga, por escritório: não conta as chamadas. */
  "LEGACY_SYNC_NOT_METERED",
  /** O processo morreu no meio: as chamadas feitas não foram gravadas. */
  "RUN_ABANDONED",
  "RUN_IN_PROGRESS",
  /** Provedor sem medição (DJEN). */
  "NOT_METERED",
  /** Chamada da conta da plataforma: não pertence a um escritório. */
  "SHARED_CALLS",
] as const;
export type UsageReason = (typeof USAGE_REASONS)[number];

/** Linha de `SijIngestRun` (sem mensagem de erro e sem conta). */
export interface IngestRunRow {
  trigger: string;
  status: string;
  startedAt: Date;
  finishedAt: Date | null;
  apiCalls: number;
  pages: number;
  itemsReceived: number;
  itemsNew: number;
  itemsChanged: number;
  itemsInvalid: number;
  itemsDelivered: number;
  itemsUnassigned: number;
  itemsConflict: number;
  errorCode: string | null;
}

/** Linha de `IntegrationSyncRun` do SIJ com janela (leitura ou entrega). */
export interface TenantRunRow {
  trigger: string;
  startedAt: Date;
}

export interface UsageCounts {
  /** `null` = indisponível. Com PARTIAL é o mínimo conhecido. */
  calls: number | null;
  measurement: UsageMeasurement;
  reasons: UsageReason[];
  callsByTrigger: { cron: number; manual: number; retro: number } | null;
  pages: number;
  items: {
    received: number;
    new: number;
    changed: number;
    delivered: number;
    unassigned: number;
    conflict: number;
    invalid: number;
  };
  runs: { total: number; failed: number; unmeasured: number };
}

export interface UsageDay extends UsageCounts {
  day: string;
}

export interface UsagePeriod {
  from: string;
  to: string;
}

/** Dia civil que existe de fato (recusa 2026-02-30). */
function isRealDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/** `null` = período recusado: formato, ordem, futuro ou mais de 92 dias. */
export function parseUsagePeriod(
  from: string | null,
  to: string | null,
  now: Date,
): UsagePeriod | null {
  if (!from || !to || !isRealDateKey(from) || !isRealDateKey(to)) return null;
  if (from > to || to > dateKeyInSaoPaulo(now)) return null;
  const days =
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000 +
    1;
  return days > USAGE_MAX_DAYS ? null : { from, to };
}

export function daysOfPeriod(period: UsagePeriod): string[] {
  const out: string[] = [];
  for (let day = period.from; day <= period.to; day = addDaysToDateKey(day, 1))
    out.push(day);
  return out;
}

/** Motivo pelo qual `apiCalls` desta execução não vale; `null` = vale. */
function unmeasuredReason(run: IngestRunRow): UsageReason | null {
  if (run.status === "RUNNING") return "RUN_IN_PROGRESS";
  if (run.errorCode === "ABANDONED") return "RUN_ABANDONED";
  return null;
}

/**
 * A ingestão central também grava `IntegrationSyncRun` ao entregar a cada
 * escritório. Só é sincronização ANTIGA (com chamada própria, não contada) a
 * linha que não nasceu durante uma execução central. O retroativo entrega
 * sempre como MANUAL: não explica uma linha CRON.
 */
export function isLegacySync(
  row: TenantRunRow,
  central: readonly IngestRunRow[],
): boolean {
  const at = row.startedAt.getTime();
  return !central.some(
    (run) =>
      run.trigger !== "REDISTRIBUTE" &&
      (run.trigger !== "RETRO" || row.trigger === "MANUAL") &&
      run.startedAt.getTime() <= at &&
      (run.finishedAt === null || at <= run.finishedAt.getTime()),
  );
}

function summarize(
  runs: readonly IngestRunRow[],
  legacyRuns: number,
): UsageCounts {
  const reasons = new Set<UsageReason>();
  if (legacyRuns > 0) reasons.add("LEGACY_SYNC_NOT_METERED");
  let unmeasured = legacyRuns;
  let measured = 0;
  let failed = 0;
  let pages = 0;
  const byTrigger = { cron: 0, manual: 0, retro: 0 };
  const items = {
    received: 0,
    new: 0,
    changed: 0,
    delivered: 0,
    unassigned: 0,
    conflict: 0,
    invalid: 0,
  };
  for (const run of runs) {
    if (run.status === "FAILED") failed++;
    pages += run.pages;
    items.received += run.itemsReceived;
    items.new += run.itemsNew;
    items.changed += run.itemsChanged;
    items.delivered += run.itemsDelivered;
    items.unassigned += run.itemsUnassigned;
    items.conflict += run.itemsConflict;
    items.invalid += run.itemsInvalid;
    // Redistribuição relê a área de preparação: nunca chama o fornecedor.
    if (run.trigger === "REDISTRIBUTE") continue;
    const reason = unmeasuredReason(run);
    if (reason) {
      reasons.add(reason);
      unmeasured++;
      continue;
    }
    measured++;
    if (run.trigger === "CRON") byTrigger.cron += run.apiCalls;
    else if (run.trigger === "RETRO") byTrigger.retro += run.apiCalls;
    else byTrigger.manual += run.apiCalls;
  }
  const measurement: UsageMeasurement =
    unmeasured === 0 ? "MEASURED" : measured > 0 ? "PARTIAL" : "UNAVAILABLE";
  const available = measurement !== "UNAVAILABLE";
  return {
    calls: available
      ? byTrigger.cron + byTrigger.manual + byTrigger.retro
      : null,
    measurement,
    reasons: USAGE_REASONS.filter((reason) => reasons.has(reason)),
    callsByTrigger: available ? byTrigger : null,
    pages,
    items,
    runs: { total: runs.length + legacyRuns, failed, unmeasured },
  };
}

/**
 * Consumo do SIJ por dia de São Paulo (dia do INÍCIO da execução) e no período.
 * `central` pode trazer execuções de antes do período: servem só para
 * reconhecer entregas que atravessaram a meia-noite.
 */
export function aggregateSijUsage(
  period: UsagePeriod,
  central: readonly IngestRunRow[],
  tenantRuns: readonly TenantRunRow[],
): { totals: UsageCounts; days: UsageDay[] } {
  const keys = daysOfPeriod(period);
  const inPeriod = new Set(keys);
  const runsByDay = new Map<string, IngestRunRow[]>();
  for (const run of central) {
    const day = dateKeyInSaoPaulo(run.startedAt);
    if (!inPeriod.has(day)) continue;
    const list = runsByDay.get(day);
    if (list) list.push(run);
    else runsByDay.set(day, [run]);
  }
  const legacyByDay = new Map<string, number>();
  for (const row of tenantRuns) {
    const day = dateKeyInSaoPaulo(row.startedAt);
    if (!inPeriod.has(day) || !isLegacySync(row, central)) continue;
    legacyByDay.set(day, (legacyByDay.get(day) ?? 0) + 1);
  }
  return {
    totals: summarize(
      [...runsByDay.values()].flat(),
      [...legacyByDay.values()].reduce((sum, n) => sum + n, 0),
    ),
    days: keys.map((day) => ({
      day,
      ...summarize(runsByDay.get(day) ?? [], legacyByDay.get(day) ?? 0),
    })),
  };
}

/* ------------------------------- respostas ------------------------------- */

interface UsageEnvelope {
  ok: true;
  version: typeof USAGE_CONTRACT_VERSION;
  period: UsagePeriod;
  timeZone: string;
  generatedAt: string;
}

export interface ProviderUsage {
  id: "sij" | "djen";
  paid: boolean;
  enabled: boolean;
  measurement: UsageMeasurement;
  reasons: UsageReason[];
  totals: UsageCounts | null;
  days: UsageDay[];
  /**
   * Foto no instante de `generatedAt`, não do período. A mesma OAB ativa em
   * dois escritórios conta 2 em `activeLinks` e 1 em `activeDistinct`: custo
   * por OAB usa `activeDistinct`.
   */
  oabs: { activeLinks: number; activeDistinct: number } | null;
  lastSuccessAt: string | null;
}

export interface PlatformUsageResponse extends UsageEnvelope {
  scope: "PLATFORM";
  providers: ProviderUsage[];
}

export interface TenantUsageResponse extends UsageEnvelope {
  scope: "TENANT";
  providers: Array<{
    id: "sij";
    paid: boolean;
    /** Sempre nulo: ver SHARED_CALLS. */
    calls: null;
    measurement: "UNAVAILABLE";
    reasons: UsageReason[];
    oabsActive: number;
    deliveries: {
      runs: number;
      failed: number;
      created: number;
      updated: number;
      days: Array<{
        day: string;
        runs: number;
        failed: number;
        created: number;
        updated: number;
      }>;
    };
    /** Chamadas do retroativo deste escritório, desde sempre (não do período).
     * Já estão no total da plataforma: nunca somar. */
    retro: { callsAllTime: number; includedInPlatformTotal: true };
  }>;
}
