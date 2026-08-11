import { describe, expect, it } from "vitest";
import {
  normalizeAccount,
  normalizeAd,
  normalizeAdSet,
  normalizeCampaign,
  normalizeInsight,
} from "./meta-mapper";

describe("normalizeAccount", () => {
  it("remove o prefixo act_ e mapeia o account_status conhecido", () => {
    const result = normalizeAccount({
      id: "act_123456",
      name: "Karine Paulino Advocacia",
      currency: "BRL",
      timezone_name: "America/Sao_Paulo",
      account_status: 1,
    });
    expect(result).toEqual({
      platform: "META",
      externalAccountId: "123456",
      name: "Karine Paulino Advocacia",
      currency: "BRL",
      timezone: "America/Sao_Paulo",
      status: "ACTIVE",
    });
  });

  it("account_status desconhecido vira o código bruto — não inventa rótulo", () => {
    const result = normalizeAccount({ id: "act_1", account_status: 555 });
    expect(result.status).toBe("555");
  });
});

describe("normalizeCampaign/AdSet/Ad", () => {
  it("normaliza datas ausentes como null, não como Date inválida", () => {
    const campaign = normalizeCampaign({ id: "c1", name: "Campanha X" });
    expect(campaign.createdTime).toBeNull();
    expect(campaign.startTime).toBeNull();
    expect(campaign.name).toBe("Campanha X");
  });

  it("converte orçamento em centavos (Meta) para reais", () => {
    const adSet = normalizeAdSet({
      id: "as1",
      campaign_id: "c1",
      name: "Conjunto",
      daily_budget: "5000",
    });
    expect(adSet.dailyBudget).toBe(50);
  });

  it("ad carrega campaign_id e adset_id para permitir denormalização", () => {
    const ad = normalizeAd({
      id: "ad1",
      campaign_id: "c1",
      adset_id: "as1",
      name: "Anúncio",
    });
    expect(ad.externalCampaignId).toBe("c1");
    expect(ad.externalAdSetId).toBe("as1");
  });
});

describe("normalizeInsight", () => {
  it("extrai leads via action_type 'lead' e soma todas as actions como conversions", () => {
    const insight = normalizeInsight({
      campaign_id: "c1",
      spend: "150.50",
      impressions: "10000",
      reach: "8000",
      clicks: "300",
      actions: [
        { action_type: "lead", value: "12" },
        { action_type: "link_click", value: "300" },
      ],
      date_start: "2026-08-01",
      date_stop: "2026-08-01",
    });
    expect(insight?.spend).toBe(150.5);
    expect(insight?.leads).toBe(12);
    expect(insight?.conversions).toBe(312); // 12 + 300, soma bruta de todas as actions
  });

  it("sem campaign_id ou date_start, devolve null (nunca inventa uma linha)", () => {
    expect(
      normalizeInsight({ date_start: "2026-08-01", date_stop: "2026-08-01" }),
    ).toBeNull();
    expect(normalizeInsight({ campaign_id: "c1" } as never)).toBeNull();
  });

  it("data do insight vira meia-noite America/Sao_Paulo (não UTC puro)", () => {
    const insight = normalizeInsight({
      campaign_id: "c1",
      date_start: "2026-08-01",
      date_stop: "2026-08-01",
    });
    // -03:00 → 2026-08-01T00:00:00-03:00 = 2026-08-01T03:00:00.000Z
    expect(insight?.date.toISOString()).toBe("2026-08-01T03:00:00.000Z");
  });

  it("sem actions, leads e conversions ficam zero (não null, não erro)", () => {
    const insight = normalizeInsight({
      campaign_id: "c1",
      spend: "10",
      date_start: "2026-08-01",
      date_stop: "2026-08-01",
    });
    expect(insight?.leads).toBe(0);
    expect(insight?.conversions).toBe(0);
  });
});
