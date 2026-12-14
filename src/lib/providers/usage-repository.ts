/**
 * A6.1 (Feature-068) — leitura do consumo dos provedores para a ponte da
 * plataforma. Só leitura do banco: nunca chama o SIJ nem o DJEN. Os `select`
 * trazem apenas números, datas e códigos; mensagem de erro, conta, OAB e
 * conteúdo não são lidos.
 */
import { prisma } from "@/lib/prisma";
import {
  addDays,
  DASHBOARD_TIME_ZONE,
  dateKeyInSaoPaulo,
  startOfSaoPauloDate,
} from "@/lib/dashboard/date";
import { SIJ_PROVIDER } from "@/lib/sij/normalize";
import { getPlatformSijConfig } from "@/lib/sij/config";
import { platformSijAccountKey } from "@/lib/sij/monitored-oab";
import {
  aggregateSijUsage,
  daysOfPeriod,
  USAGE_CONTRACT_VERSION,
  type PlatformUsageResponse,
  type TenantUsageResponse,
  type UsagePeriod,
} from "./usage-contract";

type Db = typeof prisma;

interface UsageOptions {
  db?: Db;
  now?: Date;
  accountKey?: string;
}

function envelope(period: UsagePeriod, now: Date) {
  return {
    ok: true,
    version: USAGE_CONTRACT_VERSION,
    period,
    timeZone: DASHBOARD_TIME_ZONE,
    generatedAt: now.toISOString(),
  } as const;
}

function periodRange(period: UsagePeriod) {
  return {
    gte: startOfSaoPauloDate(period.from),
    lt: addDays(startOfSaoPauloDate(period.to), 1),
  };
}

export async function loadPlatformUsage(
  period: UsagePeriod,
  options: UsageOptions = {},
): Promise<PlatformUsageResponse> {
  const db = options.db ?? prisma;
  const now = options.now ?? new Date();
  const accountKey = options.accountKey ?? platformSijAccountKey();
  const range = periodRange(period);

  const [central, tenantRuns, activeOabs, lastSuccess] = await Promise.all([
    db.sijIngestRun.findMany({
      // Um dia antes: execução que atravessou a meia-noite explica entregas.
      where: {
        accountKey,
        startedAt: { gte: addDays(range.gte, -1), lt: range.lt },
      },
      select: {
        trigger: true,
        status: true,
        startedAt: true,
        finishedAt: true,
        apiCalls: true,
        pages: true,
        itemsReceived: true,
        itemsNew: true,
        itemsChanged: true,
        itemsInvalid: true,
        itemsDelivered: true,
        itemsUnassigned: true,
        itemsConflict: true,
        errorCode: true,
      },
    }),
    // Com janela = leu o fornecedor (modo antigo) ou recebeu da central. A
    // redistribuição grava janela nula e nunca chama o fornecedor.
    db.integrationSyncRun.findMany({
      where: {
        provider: SIJ_PROVIDER,
        windowFrom: { not: null },
        startedAt: range,
      },
      select: { trigger: true, startedAt: true },
    }),
    db.monitoredOab.groupBy({
      by: ["uf", "number"],
      where: {
        sijStatus: "ACTIVE",
        OR: [{ sijAccountKey: null }, { sijAccountKey: accountKey }],
      },
      _count: { _all: true },
    }),
    db.sijIngestRun.findFirst({
      where: {
        accountKey,
        trigger: { not: "REDISTRIBUTE" },
        status: { in: ["OK", "PARTIAL"] },
      },
      orderBy: { startedAt: "desc" },
      select: { finishedAt: true },
    }),
  ]);

  const { totals, days } = aggregateSijUsage(period, central, tenantRuns);
  return {
    ...envelope(period, now),
    scope: "PLATFORM",
    providers: [
      {
        id: "sij",
        paid: true,
        enabled: getPlatformSijConfig() !== null,
        measurement: totals.measurement,
        reasons: totals.reasons,
        totals,
        days,
        oabs: {
          activeLinks: activeOabs.reduce((sum, o) => sum + o._count._all, 0),
          activeDistinct: activeOabs.length,
        },
        lastSuccessAt: lastSuccess?.finishedAt?.toISOString() ?? null,
      },
      {
        // Gratuito e com cache de borda: não há contagem confiável.
        id: "djen",
        paid: false,
        enabled: true,
        measurement: "UNAVAILABLE",
        reasons: ["NOT_METERED"],
        totals: null,
        days: [],
        oabs: null,
        lastSuccessAt: null,
      },
    ],
  };
}

/** `null` = escritório inexistente. */
export async function loadTenantUsage(
  slug: string,
  period: UsagePeriod,
  options: UsageOptions = {},
): Promise<TenantUsageResponse | null> {
  const db = options.db ?? prisma;
  const now = options.now ?? new Date();
  const tenant = await db.tenant.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (!tenant) return null;
  const tenantId = tenant.id;

  const [runs, oabsActive, retros] = await Promise.all([
    // `fetched` fica de fora: no modo antigo ele conta a janela inteira do
    // fornecedor, não o que é deste escritório.
    db.integrationSyncRun.findMany({
      where: {
        tenantId,
        provider: SIJ_PROVIDER,
        startedAt: periodRange(period),
      },
      select: { startedAt: true, status: true, created: true, updated: true },
    }),
    db.monitoredOab.count({ where: { tenantId, sijStatus: "ACTIVE" } }),
    db.sijRetroUsage.findMany({
      where: { tenantId },
      select: { summary: true },
    }),
  ]);

  const empty = () => ({ runs: 0, failed: 0, created: 0, updated: 0 });
  const total = empty();
  const byDay = new Map(daysOfPeriod(period).map((day) => [day, empty()]));
  for (const run of runs) {
    const day = byDay.get(dateKeyInSaoPaulo(run.startedAt));
    if (!day) continue;
    for (const target of [day, total]) {
      target.runs++;
      if (run.status === "FAILED") target.failed++;
      target.created += run.created;
      target.updated += run.updated;
    }
  }
  const callsAllTime = retros.reduce((sum, retro) => {
    const calls = (retro.summary as { apiCalls?: unknown } | null)?.apiCalls;
    return sum + (typeof calls === "number" && calls > 0 ? calls : 0);
  }, 0);

  return {
    ...envelope(period, now),
    scope: "TENANT",
    providers: [
      {
        id: "sij",
        paid: true,
        calls: null,
        measurement: "UNAVAILABLE",
        reasons: ["SHARED_CALLS"],
        oabsActive,
        deliveries: {
          ...total,
          days: [...byDay].map(([day, counts]) => ({ day, ...counts })),
        },
        retro: { callsAllTime, includedInPlatformTotal: true },
      },
    ],
  };
}
