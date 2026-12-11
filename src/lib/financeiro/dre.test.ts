import { describe, expect, it } from "vitest";
import { buildDre, type DreExpenseRow, type DreRevenueRow } from "./dre";
import {
  dreLineHref,
  parseFinancePageState,
  serializeFinancePageState,
} from "./page-state";

const period = { from: "2027-03-01", to: "2027-03-31" };
const previous = { from: "2027-02-01", to: "2027-02-28" };

// Exemplo do plano (fictício): parcela de acordo recebida — escritório
// R$ 1.100 (bruto), parceiro R$ 240.
const revenue: DreRevenueRow[] = [
  {
    day: "2027-03-10",
    nature: "receita_honorario",
    grossCents: 110000,
    partnerCents: 24000,
  },
  {
    day: "2027-03-11",
    nature: "receita_outros",
    grossCents: 5000,
    partnerCents: 0,
  },
  {
    day: "2027-03-12",
    nature: "receita_financeira",
    grossCents: 1234,
    partnerCents: 0,
  },
  {
    day: "2027-03-13",
    nature: "aporte_socio",
    grossCents: 300000,
    partnerCents: 0,
  },
  {
    day: "2027-02-10",
    nature: "receita_honorario",
    grossCents: 50000,
    partnerCents: 0,
  },
  {
    day: "2027-01-15",
    nature: "receita_honorario",
    grossCents: 20000,
    partnerCents: 0,
  },
  {
    day: "2026-12-20",
    nature: "receita_honorario",
    grossCents: 99999,
    partnerCents: 0,
  },
];
const expenses: DreExpenseRow[] = [
  { day: "2027-03-05", nature: "despesa_operacional", cents: 20000 },
  { day: "2027-03-06", nature: "marketing", cents: 3000 },
  { day: "2027-03-07", nature: "pro_labore", cents: 40000 },
  { day: "2027-03-07", nature: "encargo_patronal", cents: 8000 },
  { day: "2027-03-20", nature: "imposto", cents: 6000 },
  { day: "2027-03-21", nature: "distribuicao_lucro", cents: 100000 },
  { day: "2027-03-22", nature: "repasse_parceiro", cents: 1500 },
  { day: "2027-02-05", nature: "despesa_operacional", cents: 10000 },
];

const dre = buildDre({ revenue, expenses, period, previous });
const amount = (key: string) => dre.lines.find((l) => l.key === key)?.amount;
const prev = (key: string) => dre.lines.find((l) => l.key === key)?.previous;

describe("DRE gerencial", () => {
  it("separa honorários, parceiros, outras e financeiras", () => {
    expect(amount("honorarios")).toBe(1100);
    expect(amount("parceiros")).toBe(240);
    expect(amount("outras_receitas")).toBe(50);
    expect(amount("receitas_financeiras")).toBe(12.34);
    expect(amount("receita_propria")).toBe(922.34);
  });

  it("despesas por grupo; distribuição e aporte ficam fora do resultado", () => {
    expect(amount("despesas_operacionais")).toBe(230);
    expect(amount("repasses_fixos")).toBe(15);
    expect(amount("pro_labore")).toBe(480);
    expect(amount("resultado_operacional")).toBe(197.34);
    expect(amount("impostos")).toBe(60);
    expect(amount("lucro_gerencial")).toBe(137.34);
    expect(dre.outsideResult).toEqual([
      expect.objectContaining({
        nature: "aporte_socio",
        direction: "entrada",
        amount: 3000,
      }),
      expect.objectContaining({
        nature: "distribuicao_lucro",
        direction: "saida",
        amount: 1000,
      }),
    ]);
  });

  it("identidade: lucro + entradas − saídas fora do resultado = caixa do período", () => {
    const netIn = revenue
      .filter((r) => r.day >= period.from && r.day <= period.to)
      .reduce((s, r) => s + r.grossCents - r.partnerCents, 0);
    const out = expenses
      .filter((r) => r.day >= period.from && r.day <= period.to)
      .reduce((s, r) => s + r.cents, 0);
    expect(dre.cashResult).toBe((netIn - out) / 100);
  });

  it("período anterior linha a linha", () => {
    expect(prev("honorarios")).toBe(500);
    expect(prev("despesas_operacionais")).toBe(100);
    expect(prev("lucro_gerencial")).toBe(400);
  });

  it("acumulado do ano começa em 1º de janeiro do ano do fim do período", () => {
    expect(dre.yearToDate.from).toBe("2027-01-01");
    // 922,34 (mar) + 500 (fev) + 200 (jan); dezembro de 2026 fica de fora.
    expect(dre.yearToDate.ownRevenue).toBe(1622.34);
  });

  it("margem sobre a receita própria; sem receita, null", () => {
    expect(dre.margin).toBe(14.9);
    const empty = buildDre({ revenue: [], expenses, period, previous: null });
    expect(empty.margin).toBeNull();
    expect(empty.lines.every((l) => l.previous === null)).toBe(true);
  });

  it("linhas com origem têm drill; subtotais e repasse fixo não", () => {
    const drills = Object.fromEntries(dre.lines.map((l) => [l.key, l.drill]));
    expect(drills.despesas_operacionais).toEqual({
      type: "despesa",
      natures: [
        "despesa_operacional",
        "marketing",
        "pagamento_advogado_contratado",
        "reembolso",
      ],
    });
    expect(drills.receita_propria).toBeNull();
    expect(drills.repasses_fixos).toBeNull();
  });
});

describe("drill-down na URL", () => {
  it("dreLineHref abre a lista com pagamento no período e a natureza da linha", () => {
    const href = dreLineHref({
      type: "despesa",
      natures: ["pro_labore", "encargo_patronal"],
      ...period,
    });
    const state = parseFinancePageState(href.split("?")[1] ?? "");
    expect(state).toMatchObject({
      tab: "lancamentos",
      type: "despesa",
      status: "liquidado",
      nature: ["pro_labore", "encargo_patronal"],
      period: { kind: "custom", from: period.from, to: period.to },
    });
  });

  it("natureza desconhecida na URL é descartada", () => {
    const state = parseFinancePageState("natureza=imposto,hackeado");
    expect(state.nature).toEqual(["imposto"]);
    expect(state.tab).toBe("lancamentos");
    expect(serializeFinancePageState(state)).toContain("natureza=imposto");
  });
});
