import { beforeEach, describe, expect, it, vi } from "vitest";

const financialEntry = vi.hoisted(() => ({
  aggregate: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { financialEntry },
}));

import { computeSummary } from "./finance-repository";

describe("computeSummary — receita real do escritório (Financeiro geral e ficha do cliente)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lançamento comum soma o próprio amount, como sempre", async () => {
    financialEntry.findMany
      .mockResolvedValueOnce([
        { amount: 500, paidAmount: null, agreementInstallment: null },
      ]) // receitasPagas
      .mockResolvedValueOnce([{ amount: 200, agreementInstallment: null }]) // receitasAbertas
      .mockResolvedValueOnce([]); // despesasPagas
    financialEntry.aggregate.mockResolvedValueOnce({ _sum: { amount: 0 } }); // aPagar

    await expect(computeSummary()).resolves.toEqual({
      aReceber: 200,
      recebido: 500,
      aPagar: 0,
      pago: 0,
      saldo: 500,
    });
  });

  it("parcela de acordo com repasse ao cliente conta só honorários+sucumbência, nunca o valor bruto (Épico 01)", async () => {
    financialEntry.findMany
      .mockResolvedValueOnce([
        // R$30.000 recebidos, mas só R$9.000 são honorários do escritório.
        {
          amount: 30_000,
          paidAmount: 30_000,
          agreementInstallment: { feeAmount: 9_000, succumbencyFeeAmount: 0 },
        },
      ])
      .mockResolvedValueOnce([
        {
          amount: 30_000,
          agreementInstallment: {
            feeAmount: 9_000,
            succumbencyFeeAmount: 1_000,
          },
        },
      ])
      .mockResolvedValueOnce([]);
    financialEntry.aggregate.mockResolvedValueOnce({ _sum: { amount: 0 } });

    await expect(computeSummary()).resolves.toEqual({
      aReceber: 10_000,
      recebido: 9_000,
      aPagar: 0,
      pago: 0,
      saldo: 9_000,
    });
  });

  it("filtra por clientId quando informado (ficha do cliente)", async () => {
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    await computeSummary(42);

    expect(financialEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ clientId: 42 }),
      }),
    );
  });
});
