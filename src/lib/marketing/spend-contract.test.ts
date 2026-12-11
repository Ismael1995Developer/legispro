import { describe, expect, it } from "vitest";
import {
  computeMarketingKpis,
  externalKey,
  marketingCostForResult,
  marketingInvestmentForKpis,
  planMarketingImport,
  type MarketingSpendImportRow,
} from "./spend-contract";

const row = (
  externalId: string,
  over: Partial<MarketingSpendImportRow> = {},
): MarketingSpendImportRow => ({
  source: "meta_ads",
  externalId,
  date: "2027-02-01",
  amountCents: 150000,
  ...over,
});

describe("planMarketingImport", () => {
  it("reimportar não duplica: chave já existente e repetida no lote", () => {
    const plan = planMarketingImport(
      [row("fatura-1"), row("fatura-2"), row("fatura-2"), row(" fatura-3 ")],
      new Set([externalKey("meta_ads", "fatura-1")]),
    );
    expect(plan.create.map((r) => r.externalId)).toEqual([
      "fatura-2",
      " fatura-3 ",
    ]);
    expect(plan.duplicates).toEqual([
      { key: "meta_ads:fatura-1", reason: "ja_importado" },
      { key: "meta_ads:fatura-2", reason: "repetido_no_lote" },
    ]);
  });

  it("mesma chave em origens diferentes não é duplicata", () => {
    const plan = planMarketingImport(
      [row("x"), row("x", { source: "google_ads" })],
      new Set(),
    );
    expect(plan.create).toHaveLength(2);
  });

  it("recusa sem id, valor não positivo, data inválida e origem desconhecida", () => {
    const plan = planMarketingImport(
      [
        row(""),
        row("a", { amountCents: 0 }),
        row("b", { date: "01/02/2027" }),
        row("c", { source: "tiktok" as never }),
      ],
      new Set(),
    );
    expect(plan.invalid.map((i) => i.index)).toEqual([0, 1, 2, 3]);
    expect(plan.create).toEqual([]);
  });
});

describe("gasto no resultado sem contar a Meta duas vezes", () => {
  const base = {
    financeCents: 200000,
    financeFromMetaCents: 0,
    metaSyncCents: 150000,
    manualCents: 50000,
  };

  it("Meta fora do Financeiro: soma à parte", () => {
    expect(
      marketingCostForResult({ ...base, metaSpendInFinance: false }),
    ).toEqual({
      cents: 350000,
      metaOutsideFinanceCents: 150000,
    });
  });

  it("'gasto da Meta já lançado no Financeiro': só o Financeiro", () => {
    expect(
      marketingCostForResult({ ...base, metaSpendInFinance: true }).cents,
    ).toBe(200000);
  });

  it("importação da Meta no Financeiro (chave externa) também evita somar de novo", () => {
    expect(
      marketingCostForResult({
        ...base,
        financeFromMetaCents: 150000,
        metaSpendInFinance: false,
      }).metaOutsideFinanceCents,
    ).toBe(0);
  });

  it("indicadores usam Meta sincronizada + manual, nunca o Financeiro junto", () => {
    expect(
      marketingInvestmentForKpis({ ...base, metaSpendInFinance: true }),
    ).toBe(200000);
  });
});

describe("computeMarketingKpis", () => {
  it("CPL, CAC, ROAS e ROI com a receita própria atribuída", () => {
    const k = computeMarketingKpis({
      investmentCents: 200000,
      leads: 40,
      newClients: 4,
      attributedRevenueCents: 1000000,
    });
    expect(k).toMatchObject({
      investment: 2000,
      cpl: 50,
      cac: 500,
      roas: 5,
      roi: 400,
    });
  });

  it("sem investimento ou sem base: null, nunca zero inventado", () => {
    const k = computeMarketingKpis({
      investmentCents: 0,
      leads: 0,
      newClients: 0,
      attributedRevenueCents: 50000,
    });
    expect(k).toMatchObject({ cpl: null, cac: null, roas: null, roi: null });
    const semLeads = computeMarketingKpis({
      investmentCents: 1000,
      leads: 0,
      newClients: 0,
      attributedRevenueCents: 0,
    });
    expect(semLeads.cpl).toBeNull();
    expect(semLeads.cac).toBeNull();
    expect(semLeads.roi).toBe(-100);
  });
});
