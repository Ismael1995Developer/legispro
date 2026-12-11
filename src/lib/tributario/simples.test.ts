import { describe, expect, it } from "vitest";
import rulesFile from "../../../prisma/tax-rules/simples-anexo-iv.json";
import {
  bracketIndex,
  displayedTax,
  estimateIbsCbs,
  estimateSimplesAnexoIV,
  parseBrackets,
  rbt12Window,
  reserveEstimate,
  ruleForPeriod,
  type TaxRuleLike,
} from "./simples";

const published: TaxRuleLike[] = rulesFile.rules.map((r) => ({
  ...r,
  status: "publicado",
  brackets: parseBrackets(r.brackets),
}));
const rule2027 = ruleForPeriod(published, "simples_anexo_iv", "2027-03")!;

/** RBT12 uniforme: total dividido pelos 12 meses anteriores. */
function revenue(periodMonth: string, totalCents: number) {
  const window = rbt12Window(periodMonth);
  const base = Math.floor(totalCents / 12);
  return Object.fromEntries(
    window.map((m, i) => [m, i === 11 ? totalCents - base * 11 : base]),
  );
}

describe("faixas do Anexo IV (2027–2028)", () => {
  const brackets = rule2027.brackets;
  it.each([
    [180000_00, 0],
    [180000_01, 1],
    [360000_00, 1],
    [360000_01, 2],
    [720000_00, 2],
    [720000_01, 3],
    [1800000_00, 3],
    [1800000_01, 4],
    [3600000_00, 4],
    [3600000_01, 5],
    [4800000_00, 5],
    [4800000_01, -1],
  ])("RBT12 %i centavos → faixa índice %i", (cents, index) => {
    expect(bracketIndex(brackets, cents)).toBe(index);
  });

  it("6ª faixa: 32,9% em 2027–2028 e 33% a partir de 2029", () => {
    expect(rule2027.brackets[5]!.rate).toBe(32.9);
    expect(
      ruleForPeriod(published, "simples_anexo_iv", "2029-01")!.brackets[5]!
        .rate,
    ).toBe(33);
    expect(
      ruleForPeriod(published, "simples_anexo_iv", "2028-12")!.version,
    ).toBe(1);
  });

  it("regra não publicada não é usada", () => {
    const drafts = published.map((r) => ({ ...r, status: "validado" }));
    expect(ruleForPeriod(drafts, "simples_anexo_iv", "2027-03")).toBeNull();
  });
});

describe("estimateSimplesAnexoIV", () => {
  it("exemplo do plano: RBT12 R$ 300 mil, faixa 2, AE 6,30%, mês R$ 25 mil → DAS R$ 1.575", () => {
    const r = estimateSimplesAnexoIV({
      rule: rule2027,
      periodMonth: "2027-03",
      openedAt: "2020-01-01",
      monthlyRevenueCents: revenue("2027-03", 300000_00),
      revenueCents: 25000_00,
    });
    expect(r).toMatchObject({
      status: "ok",
      bracket: 2,
      nominalRate: 9,
      estimatedCents: 1575_00,
    });
    if (r.status === "ok") expect(r.effectiveRate).toBeCloseTo(0.063, 10);
  });

  it("mudança de faixa: RBT12 R$ 400 mil cai na faixa 3", () => {
    const r = estimateSimplesAnexoIV({
      rule: rule2027,
      periodMonth: "2027-03",
      openedAt: "2020-01-01",
      monthlyRevenueCents: revenue("2027-03", 400000_00),
      revenueCents: 10000_00,
    });
    expect(r).toMatchObject({ status: "ok", bracket: 3 });
    if (r.status === "ok")
      expect(r.effectiveRate).toBeCloseTo(
        (400000 * 0.102 - 12420) / 400000,
        10,
      );
  });

  it("recém-aberto (menos de 12 meses) pede o percentual do contador", () => {
    const r = estimateSimplesAnexoIV({
      rule: rule2027,
      periodMonth: "2027-03",
      openedAt: "2026-06-15",
      monthlyRevenueCents: revenue("2027-03", 100000_00),
      revenueCents: 10000_00,
    });
    expect(r).toMatchObject({ status: "dados_insuficientes" });
    if (r.status !== "ok") expect(r.reason).toMatch(/contador/);
  });

  it("sem data de início, sem regra ou acima do limite: dados insuficientes", () => {
    const base = {
      periodMonth: "2027-03",
      monthlyRevenueCents: revenue("2027-03", 300000_00),
      revenueCents: 1,
    };
    expect(
      estimateSimplesAnexoIV({ ...base, rule: rule2027, openedAt: null })
        .status,
    ).toBe("dados_insuficientes");
    expect(
      estimateSimplesAnexoIV({ ...base, rule: null, openedAt: "2020-01-01" })
        .status,
    ).toBe("dados_insuficientes");
    expect(
      estimateSimplesAnexoIV({
        ...base,
        rule: rule2027,
        openedAt: "2020-01-01",
        monthlyRevenueCents: revenue("2027-03", 5000000_00),
      }).status,
    ).toBe("dados_insuficientes");
  });

  it("janela do RBT12 são os 12 meses anteriores, virando o ano", () => {
    expect(rbt12Window("2027-01")).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });
});

describe("IBS/CBS, reserva e exibição", () => {
  it("sem alíquota do contador não estima; art. 127 reduz 30% só no período confirmado", () => {
    const art127 = {
      eligible: true,
      validFrom: "2027-01-01",
      validTo: "2027-12-31",
    };
    expect(
      estimateIbsCbs({
        revenueCents: 10000_00,
        ratePercent: null,
        art127,
        periodMonth: "2027-03",
      }).status,
    ).toBe("dados_insuficientes");
    expect(
      estimateIbsCbs({
        revenueCents: 10000_00,
        ratePercent: 10,
        art127,
        periodMonth: "2027-03",
      }),
    ).toEqual({
      status: "ok",
      estimatedCents: 700_00,
      reduced: true,
    });
    expect(
      estimateIbsCbs({
        revenueCents: 10000_00,
        ratePercent: 10,
        art127,
        periodMonth: "2028-01",
      }),
    ).toMatchObject({
      estimatedCents: 1000_00,
      reduced: false,
    });
  });

  it("reserva percentual e prioridade pago › apurado › estimado (nunca soma)", () => {
    expect(reserveEstimate(25000_00, 8)).toBe(2000_00);
    expect(
      displayedTax({ paidCents: 100, assessedCents: 200, estimatedCents: 300 }),
    ).toEqual({ source: "pago", cents: 100 });
    expect(
      displayedTax({
        paidCents: null,
        assessedCents: 200,
        estimatedCents: 300,
      }),
    ).toEqual({ source: "apurado", cents: 200 });
    expect(
      displayedTax({ paidCents: 0, assessedCents: null, estimatedCents: 300 }),
    ).toEqual({ source: "estimado", cents: 300 });
  });
});
