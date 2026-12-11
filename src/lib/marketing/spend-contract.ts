/**
 * Contrato de dados do gasto de marketing (Fase 10) — puro, em centavos.
 * Preparação para o módulo de Marketing; nenhuma integração nova aqui.
 *
 * Fontes do gasto:
 *  - `financeiro`: lançamentos com natureza `marketing` (o que o escritório
 *    pagou e lançou). Importação futura grava `externalSource`/`externalId`,
 *    únicos por escritório no banco — reimportar não duplica.
 *  - `meta_sync`: gasto sincronizado da Meta (MarketingCampaignInsight).
 *  - `manual`: MarketingInvestment lançado na Rentabilidade (outros canais).
 *
 * Regra anti-duplicidade: com "o gasto da Meta já está lançado no
 * Financeiro", o resultado usa só o Financeiro; sem ela, o gasto da Meta é
 * somado ao resultado à parte (nunca escrito no Financeiro). Os indicadores
 * de aquisição usam sempre a Meta sincronizada + manual — granulares por
 * campanha/canal — e nunca somam também o lançamento do Financeiro.
 */
import {
  calculateCAC,
  calculateCPL,
  calculateROAS,
} from "@/lib/rentabilidade/calculations";

export const MARKETING_EXTERNAL_SOURCES = [
  "meta_ads",
  "google_ads",
  "outro",
] as const;
export type MarketingExternalSource =
  (typeof MARKETING_EXTERNAL_SOURCES)[number];

export const META_SPEND_IN_FINANCE_SETTING = "marketing.meta_spend_in_finance";

/** Linha candidata de importação de gasto (fatura/relatório da plataforma). */
export interface MarketingSpendImportRow {
  source: MarketingExternalSource;
  /** Id estável na plataforma (fatura, cobrança, dia+conta). */
  externalId: string;
  date: string;
  amountCents: number;
}

export const externalKey = (source: string, externalId: string) =>
  `${source}:${externalId.trim()}`;

/** Separa o que é novo do que já existe (mesma chave no escritório) ou se
 * repete no próprio lote. Valor inválido não entra. */
export function planMarketingImport(
  rows: readonly MarketingSpendImportRow[],
  existingKeys: ReadonlySet<string>,
): {
  create: MarketingSpendImportRow[];
  duplicates: { key: string; reason: "ja_importado" | "repetido_no_lote" }[];
  invalid: { index: number; reason: string }[];
} {
  const seen = new Set<string>();
  const create: MarketingSpendImportRow[] = [];
  const duplicates: {
    key: string;
    reason: "ja_importado" | "repetido_no_lote";
  }[] = [];
  const invalid: { index: number; reason: string }[] = [];
  rows.forEach((row, index) => {
    if (!(MARKETING_EXTERNAL_SOURCES as readonly string[]).includes(row.source))
      return invalid.push({ index, reason: "Origem desconhecida" });
    if (!row.externalId?.trim())
      return invalid.push({ index, reason: "Sem identificador externo" });
    if (!Number.isInteger(row.amountCents) || row.amountCents <= 0)
      return invalid.push({ index, reason: "Valor inválido" });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date))
      return invalid.push({ index, reason: "Data inválida" });
    const key = externalKey(row.source, row.externalId);
    if (existingKeys.has(key))
      return duplicates.push({ key, reason: "ja_importado" });
    if (seen.has(key))
      return duplicates.push({ key, reason: "repetido_no_lote" });
    seen.add(key);
    create.push(row);
  });
  return { create, duplicates, invalid };
}

export interface MarketingSpendSources {
  /** Lançamentos `marketing` do Financeiro no período. */
  financeCents: number;
  /** Parte do Financeiro importada da Meta (`externalSource = meta_ads`). */
  financeFromMetaCents: number;
  metaSyncCents: number;
  manualCents: number;
  metaSpendInFinance: boolean;
}

/** Gasto de marketing que entra no RESULTADO, sem contar a Meta duas vezes. */
export function marketingCostForResult(s: MarketingSpendSources): {
  cents: number;
  /** Gasto da Meta somado à parte (fora do Financeiro). */
  metaOutsideFinanceCents: number;
} {
  const metaOutside =
    s.metaSpendInFinance || s.financeFromMetaCents > 0 ? 0 : s.metaSyncCents;
  return {
    cents: s.financeCents + metaOutside,
    metaOutsideFinanceCents: metaOutside,
  };
}

/** Investimento dos indicadores de aquisição (por canal/campanha). */
export function marketingInvestmentForKpis(s: MarketingSpendSources): number {
  return s.metaSyncCents + s.manualCents;
}

/** Contrato dos indicadores — `null` quando a base é zero (nunca 0 fake). */
export interface MarketingKpis {
  investment: number;
  leads: number;
  newClients: number;
  /** Receita própria do escritório atribuída (nunca valor bruto de acordo). */
  attributedRevenue: number;
  cpl: number | null;
  cac: number | null;
  roas: number | null;
  /** (receita atribuída − investimento) ÷ investimento, em %. */
  roi: number | null;
}

export function computeMarketingKpis(input: {
  investmentCents: number;
  leads: number;
  newClients: number;
  attributedRevenueCents: number;
}): MarketingKpis {
  const investment = input.investmentCents / 100;
  const revenue = input.attributedRevenueCents / 100;
  return {
    investment,
    leads: input.leads,
    newClients: input.newClients,
    attributedRevenue: revenue,
    cpl: investment > 0 ? calculateCPL(investment, input.leads) : null,
    cac: investment > 0 ? calculateCAC(investment, input.newClients) : null,
    roas: calculateROAS(revenue, investment),
    roi: investment > 0 ? ((revenue - investment) / investment) * 100 : null,
  };
}
