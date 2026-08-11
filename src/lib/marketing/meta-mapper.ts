/**
 * Normalização Meta bruto → tipos de domínio (Épico 65: `*Raw` = shape
 * externo da Graph API, `Normalized*` = shape interno, pronto para upsert).
 * Nenhuma chamada de rede aqui — só transformação pura, testável sem mock de
 * HTTP.
 */

import { startOfSaoPauloDate } from "@/lib/dashboard/date";
import {
  getMetaReportedLeads,
  type MetaAccountRaw,
  type MetaActionEntry,
  type MetaAdRaw,
  type MetaAdSetRaw,
  type MetaCampaignRaw,
  type MetaInsightRaw,
} from "@/lib/integracoes/meta";

export const META_PLATFORM = "META" as const;

/** Códigos documentados de `account_status` da Meta Marketing API. Não
 * exaustivo — o que não está aqui vira o código bruto como string (Épico 62:
 * não inventar rótulo para o que não conhecemos). */
const ACCOUNT_STATUS_LABELS: Record<number, string> = {
  1: "ACTIVE",
  2: "DISABLED",
  3: "UNSETTLED",
  7: "PENDING_RISK_REVIEW",
  8: "PENDING_SETTLEMENT",
  9: "IN_GRACE_PERIOD",
  100: "PENDING_CLOSURE",
  101: "CLOSED",
};

function toDateOrNull(value: string | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export interface NormalizedAdAccount {
  platform: typeof META_PLATFORM;
  externalAccountId: string;
  name: string | null;
  currency: string | null;
  timezone: string | null;
  status: string | null;
}

export function normalizeAccount(raw: MetaAccountRaw): NormalizedAdAccount {
  return {
    platform: META_PLATFORM,
    externalAccountId: raw.id.replace(/^act_/, ""),
    name: raw.name ?? null,
    currency: raw.currency ?? null,
    timezone: raw.timezone_name ?? null,
    status:
      raw.account_status != null
        ? (ACCOUNT_STATUS_LABELS[raw.account_status] ??
          String(raw.account_status))
        : null,
  };
}

export interface NormalizedCampaign {
  platform: typeof META_PLATFORM;
  externalCampaignId: string;
  name: string;
  objective: string | null;
  status: string | null;
  effectiveStatus: string | null;
  createdTime: Date | null;
  startTime: Date | null;
  stopTime: Date | null;
}

export function normalizeCampaign(raw: MetaCampaignRaw): NormalizedCampaign {
  return {
    platform: META_PLATFORM,
    externalCampaignId: raw.id,
    name: raw.name || "(sem nome)",
    objective: raw.objective ?? null,
    status: raw.status ?? null,
    effectiveStatus: raw.effective_status ?? null,
    createdTime: toDateOrNull(raw.created_time),
    startTime: toDateOrNull(raw.start_time),
    stopTime: toDateOrNull(raw.stop_time),
  };
}

export interface NormalizedAdSet {
  platform: typeof META_PLATFORM;
  externalAdSetId: string;
  externalCampaignId: string;
  name: string;
  status: string | null;
  effectiveStatus: string | null;
  optimizationGoal: string | null;
  dailyBudget: number | null;
  lifetimeBudget: number | null;
  startTime: Date | null;
  endTime: Date | null;
}

export function normalizeAdSet(raw: MetaAdSetRaw): NormalizedAdSet {
  return {
    platform: META_PLATFORM,
    externalAdSetId: raw.id,
    externalCampaignId: raw.campaign_id,
    name: raw.name || "(sem nome)",
    status: raw.status ?? null,
    effectiveStatus: raw.effective_status ?? null,
    optimizationGoal: raw.optimization_goal ?? null,
    dailyBudget: raw.daily_budget ? Number(raw.daily_budget) / 100 : null,
    lifetimeBudget: raw.lifetime_budget
      ? Number(raw.lifetime_budget) / 100
      : null,
    startTime: toDateOrNull(raw.start_time),
    endTime: toDateOrNull(raw.end_time),
  };
}

export interface NormalizedAd {
  platform: typeof META_PLATFORM;
  externalAdId: string;
  externalAdSetId: string;
  externalCampaignId: string;
  name: string;
  status: string | null;
  effectiveStatus: string | null;
  createdTime: Date | null;
}

export function normalizeAd(raw: MetaAdRaw): NormalizedAd {
  return {
    platform: META_PLATFORM,
    externalAdId: raw.id,
    externalAdSetId: raw.adset_id,
    externalCampaignId: raw.campaign_id,
    name: raw.name || "(sem nome)",
    status: raw.status ?? null,
    effectiveStatus: raw.effective_status ?? null,
    createdTime: toDateOrNull(raw.created_time),
  };
}

/** Soma de TODOS os tipos de action reportados pela Meta (não só leads) —
 * número bruto de conversões da plataforma, só para contexto/paridade
 * (Épico 61/62). NUNCA usado nas fórmulas de CAC/ROAS — essas usam CRM. */
function sumAllActions(actions: MetaActionEntry[] | undefined): number {
  if (!Array.isArray(actions)) return 0;
  return actions.reduce((sum, a) => sum + (Number(a.value) || 0), 0);
}

export interface NormalizedInsight {
  externalCampaignId: string;
  /** Meia-noite America/Sao_Paulo do dia do insight. */
  date: Date;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  leads: number;
  conversions: number;
}

/**
 * `date_start` chega como "YYYY-MM-DD" no fuso configurado NA CONTA da Meta
 * (Épico 48). Assumimos aqui que é America/Sao_Paulo — válido para um
 * escritório brasileiro; `meta-sync.ts` confere `account.timezone` e
 * registra aviso no MarketingSyncLog se divergir, em vez de mis-datar
 * silenciosamente.
 */
export function normalizeInsight(
  raw: MetaInsightRaw,
): NormalizedInsight | null {
  if (!raw.campaign_id || !raw.date_start) return null;
  return {
    externalCampaignId: raw.campaign_id,
    date: startOfSaoPauloDate(raw.date_start),
    spend: Number(raw.spend) || 0,
    impressions: Number(raw.impressions) || 0,
    reach: Number(raw.reach) || 0,
    clicks: Number(raw.clicks) || 0,
    leads: getMetaReportedLeads(raw.actions),
    conversions: sumAllActions(raw.actions),
  };
}
