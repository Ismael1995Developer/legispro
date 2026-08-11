/**
 * Orquestra a sincronização com a Meta Marketing API — mesmo papel que
 * `src/lib/agenda/google-sync.ts` tem para o Google: busca → normaliza →
 * upsert idempotente → registra o resultado. Uso restrito ao servidor.
 *
 * Estratégia de período (Épico 15): uma fórmula só cobre backfill e
 * incremental — sem `lastSyncedAt` (primeira vez), busca os últimos 90 dias;
 * com `lastSyncedAt`, busca desde 3 dias antes dele (reabre a janela para
 * capturar atribuição atrasada da própria Meta), nunca mais que 90 dias
 * (teto de segurança contra uma lacuna grande por sync parado).
 *
 * Falha parcial NUNCA apaga dado já sincronizado (Épico 17): não há
 * transação envolvendo o sync inteiro de propósito — o que já foi upsertado
 * fica valendo mesmo se uma etapa posterior falhar.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { dateKeyInSaoPaulo } from "@/lib/dashboard/date";
import { getMetaConfig } from "@/lib/integracoes/meta-config";
import {
  MetaApiError,
  fetchMetaAccount,
  fetchMetaAccountInsightsDaily,
  fetchMetaAdSets,
  fetchMetaAds,
  fetchMetaCampaigns,
  type MetaHealthStatus,
} from "@/lib/integracoes/meta";
import {
  normalizeAccount,
  normalizeAd,
  normalizeAdSet,
  normalizeCampaign,
  normalizeInsight,
  META_PLATFORM,
} from "./meta-mapper";

export interface MetaSyncResult {
  logId: number;
  status: "SUCCESS" | "PARTIAL" | "FAILED" | "RATE_LIMITED" | "AUTH_ERROR";
  recordsRead: number;
  recordsCreated: number;
  recordsUpdated: number;
  errorMessage: string | null;
}

interface Counters {
  read: number;
  created: number;
  updated: number;
}

function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** RATE_LIMITED/AUTH_ERROR viram o status do log; qualquer outro erro vira
 * FAILED — a mensagem detalhada continua disponível em errorMessage. */
function syncStatusFor(health: MetaHealthStatus): MetaSyncResult["status"] {
  if (health === "RATE_LIMITED") return "RATE_LIMITED";
  if (health === "INVALID_TOKEN" || health === "TOKEN_EXPIRED")
    return "AUTH_ERROR";
  return "FAILED";
}

async function upsertAccount(
  raw: Awaited<ReturnType<typeof fetchMetaAccount>>,
  counters: Counters,
): Promise<{ id: number; currency: string | null; timezone: string | null }> {
  const normalized = normalizeAccount(raw);
  counters.read++;
  const existing = await prisma.marketingAdAccount.findUnique({
    where: {
      platform_externalAccountId: {
        platform: normalized.platform,
        externalAccountId: normalized.externalAccountId,
      },
    },
    select: { id: true },
  });
  const row = await prisma.marketingAdAccount.upsert({
    where: {
      platform_externalAccountId: {
        platform: normalized.platform,
        externalAccountId: normalized.externalAccountId,
      },
    },
    create: { ...normalized, lastSyncedAt: new Date(), lastSyncError: null },
    update: { ...normalized, lastSyncedAt: new Date(), lastSyncError: null },
  });
  if (existing) counters.updated++;
  else counters.created++;
  return { id: row.id, currency: row.currency, timezone: row.timezone };
}

async function upsertCampaigns(
  accountId: number,
  raws: Awaited<ReturnType<typeof fetchMetaCampaigns>>,
  counters: Counters,
): Promise<Map<string, number>> {
  const idByExternal = new Map<string, number>();
  for (const raw of raws) {
    counters.read++;
    const normalized = normalizeCampaign(raw);
    const key = {
      platform_externalCampaignId: {
        platform: normalized.platform,
        externalCampaignId: normalized.externalCampaignId,
      },
    };
    const existing = await prisma.marketingCampaign.findUnique({
      where: key,
      select: { id: true },
    });
    const row = await prisma.marketingCampaign.upsert({
      where: key,
      create: {
        ...normalized,
        adAccountId: accountId,
        lastSyncedAt: new Date(),
      },
      update: { ...normalized, lastSyncedAt: new Date() },
    });
    if (existing) counters.updated++;
    else counters.created++;
    idByExternal.set(normalized.externalCampaignId, row.id);
  }
  return idByExternal;
}

async function upsertAdSets(
  campaignIdByExternal: Map<string, number>,
  raws: Awaited<ReturnType<typeof fetchMetaAdSets>>,
  counters: Counters,
): Promise<Map<string, number>> {
  const idByExternal = new Map<string, number>();
  for (const raw of raws) {
    const campaignId = campaignIdByExternal.get(raw.campaign_id);
    if (!campaignId) continue; // ad set órfão de uma campanha fora do escopo lido — ignora
    counters.read++;
    const normalized = normalizeAdSet(raw);
    const key = {
      platform_externalAdSetId: {
        platform: normalized.platform,
        externalAdSetId: normalized.externalAdSetId,
      },
    };
    const existing = await prisma.marketingAdSet.findUnique({
      where: key,
      select: { id: true },
    });
    const row = await prisma.marketingAdSet.upsert({
      where: key,
      create: {
        platform: normalized.platform,
        externalAdSetId: normalized.externalAdSetId,
        campaignId,
        name: normalized.name,
        status: normalized.status,
        effectiveStatus: normalized.effectiveStatus,
        optimizationGoal: normalized.optimizationGoal,
        dailyBudget: normalized.dailyBudget,
        lifetimeBudget: normalized.lifetimeBudget,
        startTime: normalized.startTime,
        endTime: normalized.endTime,
        lastSyncedAt: new Date(),
      },
      update: {
        name: normalized.name,
        status: normalized.status,
        effectiveStatus: normalized.effectiveStatus,
        optimizationGoal: normalized.optimizationGoal,
        dailyBudget: normalized.dailyBudget,
        lifetimeBudget: normalized.lifetimeBudget,
        startTime: normalized.startTime,
        endTime: normalized.endTime,
        lastSyncedAt: new Date(),
      },
    });
    if (existing) counters.updated++;
    else counters.created++;
    idByExternal.set(normalized.externalAdSetId, row.id);
  }
  return idByExternal;
}

async function upsertAds(
  campaignIdByExternal: Map<string, number>,
  adSetIdByExternal: Map<string, number>,
  raws: Awaited<ReturnType<typeof fetchMetaAds>>,
  counters: Counters,
): Promise<void> {
  for (const raw of raws) {
    const campaignId = campaignIdByExternal.get(raw.campaign_id);
    const adSetId = adSetIdByExternal.get(raw.adset_id);
    if (!campaignId || !adSetId) continue; // fora do escopo lido — ignora
    counters.read++;
    const normalized = normalizeAd(raw);
    const key = {
      platform_externalAdId: {
        platform: normalized.platform,
        externalAdId: normalized.externalAdId,
      },
    };
    const existing = await prisma.marketingAd.findUnique({
      where: key,
      select: { id: true },
    });
    await prisma.marketingAd.upsert({
      where: key,
      create: {
        platform: normalized.platform,
        externalAdId: normalized.externalAdId,
        adSetId,
        campaignId,
        name: normalized.name,
        status: normalized.status,
        effectiveStatus: normalized.effectiveStatus,
        createdTime: normalized.createdTime,
        lastSyncedAt: new Date(),
      },
      update: {
        name: normalized.name,
        status: normalized.status,
        effectiveStatus: normalized.effectiveStatus,
        lastSyncedAt: new Date(),
      },
    });
    if (existing) counters.updated++;
    else counters.created++;
  }
}

async function upsertInsights(
  campaignIdByExternal: Map<string, number>,
  currency: string | null,
  raws: Awaited<ReturnType<typeof fetchMetaAccountInsightsDaily>>,
  counters: Counters,
): Promise<void> {
  for (const raw of raws) {
    const normalized = normalizeInsight(raw);
    if (!normalized) continue;
    const campaignId = campaignIdByExternal.get(normalized.externalCampaignId);
    if (!campaignId) continue; // insight de campanha fora do escopo lido — ignora
    counters.read++;
    const key = {
      platform_campaignId_date: {
        platform: META_PLATFORM,
        campaignId,
        date: normalized.date,
      },
    };
    const existing = await prisma.marketingCampaignInsight.findUnique({
      where: key,
      select: { id: true },
    });
    await prisma.marketingCampaignInsight.upsert({
      where: key,
      create: {
        platform: META_PLATFORM,
        campaignId,
        date: normalized.date,
        spend: normalized.spend,
        currency: currency ?? "BRL",
        impressions: normalized.impressions,
        reach: normalized.reach,
        clicks: normalized.clicks,
        leads: normalized.leads,
        conversions: normalized.conversions,
      },
      update: {
        spend: normalized.spend,
        currency: currency ?? "BRL",
        impressions: normalized.impressions,
        reach: normalized.reach,
        clicks: normalized.clicks,
        leads: normalized.leads,
        conversions: normalized.conversions,
      },
    });
    if (existing) counters.updated++;
    else counters.created++;
  }
}

/** Executa uma sincronização completa (conta → campanhas → ad sets → ads →
 * insights diários). Sempre registra um MarketingSyncLog, mesmo em falha. */
export async function runMetaAdsSync(
  triggeredById: number | null = null,
): Promise<MetaSyncResult> {
  const log = await prisma.marketingSyncLog.create({
    data: { provider: "META", status: "RUNNING", triggeredById },
  });
  console.log(
    JSON.stringify({
      event: "META_SYNC_STARTED",
      logId: log.id,
      triggeredById,
    }),
  );

  const counters: Counters = { read: 0, created: 0, updated: 0 };
  const warnings: string[] = [];

  const config = getMetaConfig();
  if (!config) {
    return finalize(log.id, "FAILED", counters, warnings, [
      "Integração Meta não configurada (variáveis de ambiente ausentes).",
    ]);
  }

  try {
    const account = await fetchMetaAccount(config);
    const {
      id: accountId,
      currency,
      timezone,
    } = await upsertAccount(account, counters);
    if (timezone && timezone !== "America/Sao_Paulo") {
      warnings.push(
        `Conta Meta usa fuso "${timezone}" (esperado America/Sao_Paulo) — datas dos insights podem não bater exatamente com o calendário do escritório.`,
      );
    }

    const previousAccount = await prisma.marketingAdAccount.findUnique({
      where: { id: accountId },
      select: { lastSyncedAt: true },
    });
    const todayKey = dateKeyInSaoPaulo();
    const ninetyDaysAgo = addDays(todayKey, -90);
    const sinceFromLastSync = previousAccount?.lastSyncedAt
      ? addDays(dateKeyInSaoPaulo(previousAccount.lastSyncedAt), -3)
      : null;
    const since =
      sinceFromLastSync && sinceFromLastSync > ninetyDaysAgo
        ? sinceFromLastSync
        : ninetyDaysAgo;

    const campaignsRaw = await fetchMetaCampaigns(config);
    const campaignIdByExternal = await upsertCampaigns(
      accountId,
      campaignsRaw,
      counters,
    );

    const adSetsRaw = await fetchMetaAdSets(config);
    const adSetIdByExternal = await upsertAdSets(
      campaignIdByExternal,
      adSetsRaw,
      counters,
    );

    const adsRaw = await fetchMetaAds(config);
    await upsertAds(campaignIdByExternal, adSetIdByExternal, adsRaw, counters);

    const insightsRaw = await fetchMetaAccountInsightsDaily(
      config,
      since,
      todayKey,
    );
    await upsertInsights(campaignIdByExternal, currency, insightsRaw, counters);

    await prisma.marketingAdAccount.update({
      where: { id: accountId },
      data: { lastSyncedAt: new Date(), lastSyncError: null },
    });

    return finalize(
      log.id,
      warnings.length ? "PARTIAL" : "SUCCESS",
      counters,
      warnings,
      null,
    );
  } catch (err) {
    if (err instanceof MetaApiError) {
      // Não apaga dado já upsertado nas etapas anteriores (Épico 17) — só
      // registra o ponto onde parou. O próprio erro já vem classificado
      // (classifyGraphError), sem precisar de uma segunda chamada à Meta.
      await prisma.marketingAdAccount
        .updateMany({
          where: { platform: META_PLATFORM },
          data: { lastSyncError: err.message },
        })
        .catch(() => {});
      return finalize(log.id, syncStatusFor(err.status), counters, warnings, [
        err.message,
      ]);
    }
    const message =
      err instanceof Error ? err.message : "Erro desconhecido no sync";
    return finalize(log.id, "FAILED", counters, warnings, [message]);
  }
}

async function finalize(
  logId: number,
  status: MetaSyncResult["status"],
  counters: Counters,
  warnings: string[],
  errors: string[] | null,
): Promise<MetaSyncResult> {
  const errorMessage = [...(errors ?? []), ...warnings].join(" | ") || null;
  await prisma.marketingSyncLog.update({
    where: { id: logId },
    data: {
      finishedAt: new Date(),
      status,
      recordsRead: counters.read,
      recordsCreated: counters.created,
      recordsUpdated: counters.updated,
      errorCode: errors?.length ? status : null,
      errorMessage,
    },
  });
  console.log(
    JSON.stringify({
      event:
        status === "SUCCESS" || status === "PARTIAL"
          ? "META_SYNC_COMPLETED"
          : status === "RATE_LIMITED"
            ? "META_RATE_LIMITED"
            : status === "AUTH_ERROR"
              ? "META_AUTH_ERROR"
              : "META_SYNC_FAILED",
      logId,
      status,
      ...counters,
    }),
  );
  await recordAudit({
    action: "MARKETING_META_SYNC",
    entityType: "MarketingSyncLog",
    entityId: logId,
    changes: { status, ...counters },
  });
  return {
    logId,
    status,
    recordsRead: counters.read,
    recordsCreated: counters.created,
    recordsUpdated: counters.updated,
    errorMessage,
  };
}
