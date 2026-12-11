import { describe, expect, it } from "vitest";
import {
  buildBreakdown,
  dimensionKey,
  isResultCost,
  UNLINKED_KEY,
  type AttributedEntry,
} from "./allocation";

const rev = (key: string, cents: number, label = key): AttributedEntry => ({
  kind: "revenue",
  cents,
  key,
  label,
  nature: "receita_honorario",
});
const cost = (
  key: string,
  cents: number,
  nature: AttributedEntry["nature"] = "despesa_operacional",
): AttributedEntry => ({
  kind: "cost",
  cents,
  key,
  label: key,
  nature,
});

describe("buildBreakdown — margem direta", () => {
  it("receita própria menos custo vinculado; sem rateio por padrão", () => {
    const b = buildBreakdown([
      rev("A", 100000),
      cost("A", 20000),
      rev("B", 50000),
    ]);
    const a = b.rows.find((r) => r.key === "A")!;
    expect(a).toMatchObject({
      revenue: 1000,
      directCost: 200,
      directMargin: 800,
      allocated: null,
    });
    expect(a.directMarginPercent).toBeCloseTo(80);
    expect(b.allocation).toBeNull();
    expect(b.totals).toEqual({
      revenue: 1500,
      directCost: 200,
      directMargin: 1300,
    });
  });

  it("custo sem vínculo não vira custo direto de ninguém", () => {
    const b = buildBreakdown([rev("A", 100000), cost(UNLINKED_KEY, 30000)]);
    expect(b.rows).toHaveLength(1);
    expect(b.rows[0]!.directCost).toBe(0);
  });

  it("linha só com custo tem margem negativa e percentual nulo", () => {
    const b = buildBreakdown([cost("A", 10000)]);
    expect(b.rows[0]).toMatchObject({
      directMargin: -100,
      directMarginPercent: null,
    });
  });
});

describe("buildBreakdown — rateio proporcional à receita", () => {
  it("divide o pool pela participação na receita TOTAL (inclui a sem vínculo)", () => {
    const pool = [
      cost(UNLINKED_KEY, 40000),
      cost(UNLINKED_KEY, 20000, "pro_labore"),
    ];
    const b = buildBreakdown(
      [rev("A", 60000), rev("B", 20000), rev(UNLINKED_KEY, 20000)],
      {
        allocation: { pool, basisCents: 100000 },
      },
    );
    const a = b.rows.find((r) => r.key === "A")!;
    expect(a.revenueShare).toBeCloseTo(0.6);
    expect(a.allocated).toBe(360);
    expect(a.resultAfterAllocation).toBe(240);
    expect(b.rows.find((r) => r.key === UNLINKED_KEY)!.allocated).toBe(120);
    expect(b.allocation).toMatchObject({
      criterion: "receita",
      basis: 1000,
      pool: 600,
      poolByBucket: { operating_expense: 400, pro_labore: 200 },
      unallocated: 0,
    });
  });

  it("sem receita no período o pool fica sem rateio (nada inventado)", () => {
    const b = buildBreakdown([cost("A", 10000)], {
      allocation: { pool: [cost(UNLINKED_KEY, 5000)], basisCents: 0 },
    });
    expect(b.rows[0]!.allocated).toBe(0);
    expect(b.allocation!.unallocated).toBe(50);
  });

  it("soma do rateio das linhas = pool quando a tela não tem filtro", () => {
    const pool = [cost(UNLINKED_KEY, 33333)];
    const b = buildBreakdown(
      [rev("A", 10000), rev("B", 10000), rev("C", 10000)],
      {
        allocation: { pool, basisCents: 30000 },
      },
    );
    const sum = b.rows.reduce((s, r) => s + r.allocated!, 0);
    expect(Math.abs(sum - 333.33)).toBeLessThanOrEqual(0.02);
  });
});

describe("isResultCost", () => {
  it("operacional, imposto e pró-labore sim; repasse, distribuição e transferência não", () => {
    expect(isResultCost("despesa_operacional")).toBe(true);
    expect(isResultCost("imposto")).toBe(true);
    expect(isResultCost("encargo_patronal")).toBe(true);
    expect(isResultCost("repasse_parceiro")).toBe(false);
    expect(isResultCost("distribuicao_lucro")).toBe(false);
    expect(isResultCost("transferencia")).toBe(false);
  });
});

describe("dimensionKey", () => {
  const base = {
    clientId: 1,
    clientName: "Cliente Fictício",
    processId: null,
    processLabel: null,
    contractId: null,
    area: null,
    responsibleId: null,
    responsibleName: null,
  };

  it("sem cliente e sem processo é sem vínculo em qualquer corte", () => {
    expect(dimensionKey("area", { ...base, clientId: null }).key).toBe(
      UNLINKED_KEY,
    );
  });

  it("vinculado ao cliente sem processo: linha 'sem …' e consultivo", () => {
    expect(dimensionKey("area", base).key).toBe("sem_area");
    expect(dimensionKey("contrato", base).key).toBe("sem_contrato");
    expect(dimensionKey("tipo_servico", base).key).toBe("consultivo");
    expect(dimensionKey("cliente", base)).toEqual({
      key: "c1",
      label: "Cliente Fictício",
    });
  });

  it("com processo: contencioso e atributos do processo", () => {
    const ctx = {
      ...base,
      processId: 7,
      area: "trabalhista",
      contractId: 3,
      responsibleId: 2,
      responsibleName: "Dra. Teste",
    };
    expect(dimensionKey("tipo_servico", ctx).key).toBe("contencioso");
    expect(dimensionKey("area", ctx).label).toBe("trabalhista");
    expect(dimensionKey("contrato", ctx).key).toBe("k3");
    expect(dimensionKey("responsavel", ctx).label).toBe("Dra. Teste");
  });
});
