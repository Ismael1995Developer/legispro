import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  financialEntry: { findMany: vi.fn() },
  contract: { count: vi.fn() },
  client: { count: vi.fn() },
  agreementInstallment: { findMany: vi.fn() },
  marketingInvestment: { aggregate: vi.fn() },
  marketingCampaignInsight: { aggregate: vi.fn() },
  setting: { findFirst: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { getProfitabilitySummary } from "./repository";
import { resolveRentabilidadePeriod } from "./period";

const range = resolveRentabilidadePeriod({ kind: "year", year: 2026 });
const TENANT = "karine";
const PAID_AT = new Date("2026-05-10T15:00:00.000Z");

// Parcela de R$2.000 (honorário R$600 + sucumbência R$200) com R$500
// recebidos: 25% pago, 75% ainda a receber.
const partialInstallment = {
  feeAmount: 600,
  succumbencyFeeAmount: 200,
  agreement: { process: null },
  financialEntry: { paidAt: PAID_AT, amount: 2_000, paidAmount: 500 },
};

describe("getProfitabilitySummary — parcela de acordo paga em parte", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.contract.count.mockResolvedValue(0);
    prismaMock.client.count.mockResolvedValue(0);
    prismaMock.marketingInvestment.aggregate.mockResolvedValue({
      _sum: { amount: 0 },
    });
    prismaMock.marketingCampaignInsight.aggregate.mockResolvedValue({
      _sum: { spend: 0 },
    });
    prismaMock.agreementInstallment.findMany.mockResolvedValue([
      partialInstallment,
    ]);
    prismaMock.financialEntry.findMany.mockImplementation(
      async ({ where }: { where: { type: string } }) =>
        where.type === "receita"
          ? [
              {
                amount: 2_000,
                paidAmount: 500,
                paidAt: PAID_AT,
                category: null,
                clientId: 1,
                processId: null,
                agreementInstallment: {
                  feeAmount: 600,
                  succumbencyFeeAmount: 200,
                },
              },
            ]
          : [],
    );
  });

  it("receita de caixa conta só a proporção recebida dos honorários", async () => {
    const summary = await getProfitabilitySummary(range, {}, TENANT);

    expect(summary.honorariosRecebidos).toBeCloseTo(150);
    expect(summary.sucumbenciaRecebida).toBeCloseTo(50);
    expect(summary.receita).toBeCloseTo(200);
  });

  it("previsto x recebido: o saldo da parcela continua a receber", async () => {
    const summary = await getProfitabilitySummary(range, {}, TENANT);

    expect(summary.honorarios.previsto).toBe(600);
    expect(summary.honorarios.recebido).toBeCloseTo(150);
    expect(summary.sucumbencia.previsto).toBe(200);
    expect(summary.sucumbencia.recebido).toBeCloseTo(50);
  });
});

describe("getProfitabilitySummary — gasto da Meta sem contar duas vezes", () => {
  const marketingExpense = (externalSource: string | null) => ({
    amount: 300,
    paidAmount: null,
    paidAt: PAID_AT,
    category: "marketing_publicidade",
    nature: "marketing",
    clientId: null,
    processId: null,
    externalSource,
  });

  function arrange(expenses: unknown[], settingValue: string | null) {
    prismaMock.contract.count.mockResolvedValue(0);
    prismaMock.client.count.mockResolvedValue(0);
    prismaMock.agreementInstallment.findMany.mockResolvedValue([]);
    prismaMock.marketingInvestment.aggregate.mockResolvedValue({
      _sum: { amount: 0 },
    });
    prismaMock.marketingCampaignInsight.aggregate.mockResolvedValue({
      _sum: { spend: 1_000 },
    });
    prismaMock.setting.findFirst.mockResolvedValue(
      settingValue === null ? null : { value: settingValue },
    );
    prismaMock.financialEntry.findMany.mockImplementation(
      async ({ where }: { where: { type: string } }) =>
        where.type === "despesa" ? expenses : [],
    );
  }

  beforeEach(() => vi.clearAllMocks());

  it("Meta fora do Financeiro: resultado separado desconta o gasto sincronizado", async () => {
    arrange([marketingExpense(null)], null);
    const summary = await getProfitabilitySummary(range, {}, TENANT);
    expect(summary.resultado).toBe(-300);
    expect(summary.marketingNoResultado).toEqual({
      metaSpendInFinance: false,
      metaForaDoFinanceiro: 1_000,
      resultadoComMeta: -1_300,
    });
    expect(summary.investimentoMarketing).toBe(1_000);
    expect(prismaMock.setting.findFirst.mock.calls[0]![0].where.tenantId).toBe(
      TENANT,
    );
  });

  it("opção ligada: só o Financeiro entra no resultado", async () => {
    arrange([marketingExpense(null)], "true");
    const summary = await getProfitabilitySummary(range, {}, TENANT);
    expect(summary.marketingNoResultado.metaForaDoFinanceiro).toBe(0);
    expect(summary.marketingNoResultado.resultadoComMeta).toBe(-300);
  });

  it("lançamento importado da Meta (chave externa) também evita a soma dupla", async () => {
    arrange([marketingExpense("meta_ads")], null);
    const summary = await getProfitabilitySummary(range, {}, TENANT);
    expect(summary.marketingNoResultado.metaForaDoFinanceiro).toBe(0);
  });
});
