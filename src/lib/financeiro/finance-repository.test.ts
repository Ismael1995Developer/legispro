import { beforeEach, describe, expect, it, vi } from "vitest";

const financialEntry = vi.hoisted(() => ({
  aggregate: vi.fn(),
  findMany: vi.fn(),
  create: vi.fn(),
}));
const client = vi.hoisted(() => ({ findUnique: vi.fn() }));
const process = vi.hoisted(() => ({ findFirst: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { financialEntry, client, process },
}));

import { computeSummary, createEntries } from "./finance-repository";
import type { EntryCreateInput } from "./validation";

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

describe("createEntries — cliente opcional para despesa (Épico 01)", () => {
  beforeEach(() => vi.clearAllMocks());

  const baseRow = {
    id: 1,
    type: "despesa",
    description: "Pró-labore",
    amount: 3000,
    dueDate: new Date("2026-08-05"),
    paidAt: null,
    paidAmount: null,
    canceledAt: null,
    cancelReason: null,
    category: "pro_labore",
    paymentMethod: null,
    notes: null,
    clientId: null,
    processId: null,
    installmentGroupId: null,
    installmentNumber: 1,
    installmentTotal: 1,
    partnerLawyerId: null,
    createdById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    client: null,
    process: null,
  };

  it("cria despesa administrativa sem consultar/exigir cliente", async () => {
    financialEntry.create.mockResolvedValueOnce(baseRow);

    const result = await createEntries({
      type: "despesa",
      description: "Pró-labore",
      amount: 3000,
      dueDate: "2026-08-05",
      category: "pro_labore",
    } as EntryCreateInput);

    expect(client.findUnique).not.toHaveBeenCalled();
    expect(financialEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ clientId: null }),
      }),
    );
    expect(result[0].clientId).toBeNull();
  });

  it("cria despesa com cliente e processo vinculados (custas processuais)", async () => {
    client.findUnique.mockResolvedValueOnce({ id: 1 });
    process.findFirst.mockResolvedValueOnce({ id: 7 });
    financialEntry.create.mockResolvedValueOnce({
      ...baseRow,
      description: "Custas processuais",
      category: "custas_processuais",
      clientId: 1,
      processId: 7,
      client: { name: "João Silva" },
    });

    const result = await createEntries({
      type: "despesa",
      description: "Custas processuais",
      amount: 450,
      dueDate: "2026-08-05",
      category: "custas_processuais",
      clientId: 1,
      processId: 7,
    } as EntryCreateInput);

    expect(result[0].clientId).toBe(1);
    expect(result[0].clientName).toBe("João Silva");
  });

  it("rejeita processo vinculado sem cliente informado", async () => {
    await expect(
      createEntries({
        type: "despesa",
        description: "Custas processuais",
        amount: 100,
        dueDate: "2026-08-05",
        processId: 7,
      } as EntryCreateInput),
    ).rejects.toThrow("Informe o cliente para vincular o processo");
    expect(financialEntry.create).not.toHaveBeenCalled();
  });
});
