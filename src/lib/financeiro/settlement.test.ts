/**
 * Serviço de liquidações com Prisma mockado: trava por tenant, replay da
 * chave, baixa antiga vira liquidação antes da nova, cache recalculado,
 * acompanhante para juros e estorno que devolve o valor abatido.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
  financialEntry: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  financialSettlement: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  financialAccount: { findFirst: vi.fn() },
}));
const effects = vi.hoisted(() => vi.fn());
const audit = vi.hoisted(() => vi.fn());
const getEntry = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/audit", () => ({ recordAudit: audit }));
vi.mock("./finance-repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./finance-repository")>();
  return {
    FinanceError: actual.FinanceError,
    applyEntryWriteEffects: effects,
    getEntry,
  };
});

const { createSettlement, reverseSettlement } = await import("./settlement");

const TENANT = "tenant-a";
const KEY = "0123456789abcdef0123456789abcdef"; // gitleaks:allow
const day = (iso: string) => new Date(`${iso}T12:00:00Z`);

function entry(extra: Record<string, unknown> = {}) {
  return {
    id: 5,
    tenantId: TENANT,
    type: "receita",
    description: "Honorários",
    amount: 1000,
    originalAmount: null,
    paidAmount: null,
    paidAt: null,
    paymentMethod: null,
    canceledAt: null,
    clientId: null,
    processId: null,
    competenceMonth: null,
    agreementInstallment: null,
    ...extra,
  };
}

const settlementRow = (extra: Record<string, unknown> = {}) => ({
  id: 70,
  tenantId: TENANT,
  financialEntryId: 5,
  kind: "pagamento",
  amount: 400,
  settledAt: day("2026-12-01"),
  paymentMethod: null,
  accountId: null,
  receiptReference: null,
  notes: null,
  companionEntryId: null,
  requestKey: KEY,
  reversedAt: null,
  reverseReason: null,
  createdAt: day("2026-12-01"),
  ...extra,
});

const input = (extra: Record<string, unknown> = {}) =>
  ({
    kind: "pagamento",
    amount: 400,
    settledAt: "2026-12-01",
    requestKey: KEY,
    ...extra,
  }) as never;

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn(db),
  );
  db.$queryRaw.mockResolvedValue([{ id: 5 }]);
  getEntry.mockImplementation(async (id: number) => ({ entry: { id } }));
  db.financialEntry.update.mockImplementation(async ({ data }) => ({
    ...entry(),
    ...data,
  }));
  db.financialSettlement.create.mockImplementation(async ({ data }) => ({
    id: 70,
    ...data,
  }));
});

describe("createSettlement", () => {
  it("reenvio com a mesma chave devolve a liquidação sem gravar", async () => {
    db.financialSettlement.findFirst.mockResolvedValue(settlementRow());
    const result = await createSettlement(5, TENANT, input(), 1);
    expect(result.settlement.id).toBe(70);
    expect(db.financialSettlement.findFirst).toHaveBeenCalledWith({
      where: { tenantId: TENANT, requestKey: KEY },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("chave já usada em outro lançamento é conflito", async () => {
    db.financialSettlement.findFirst.mockResolvedValue(
      settlementRow({ financialEntryId: 99 }),
    );
    await expect(createSettlement(5, TENANT, input(), 1)).rejects.toMatchObject(
      {
        status: 409,
      },
    );
  });

  it("título de outro escritório: o lock não acha e devolve 404", async () => {
    db.financialSettlement.findFirst.mockResolvedValue(null);
    db.$queryRaw.mockResolvedValue([]);
    await expect(createSettlement(5, TENANT, input(), 1)).rejects.toMatchObject(
      {
        status: 404,
      },
    );
    expect(db.financialSettlement.create).not.toHaveBeenCalled();
  });

  it("pagamento parcial grava a liquidação e o cache, com auditoria", async () => {
    db.financialSettlement.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(settlementRow());
    db.financialEntry.findFirst.mockResolvedValue(entry());
    db.financialSettlement.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { kind: "pagamento", amount: 400, settledAt: day("2026-12-01") },
      ]);

    await createSettlement(5, TENANT, input(), 1);

    expect(db.financialSettlement.create).toHaveBeenCalledTimes(1);
    expect(db.financialEntry.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: expect.objectContaining({
        amount: 1000,
        paidAmount: 400,
        originalAmount: null,
      }),
    });
    expect(effects).toHaveBeenCalledWith(
      db,
      TENANT,
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ becamePaid: false, touchesInstallment: true }),
    );
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "SETTLE", tenantId: TENANT }),
      db,
    );
  });

  it("baixa antiga vira liquidação antes da nova e conta no saldo", async () => {
    db.financialSettlement.findFirst.mockResolvedValue(null);
    db.financialEntry.findFirst.mockResolvedValue(
      entry({ paidAt: day("2026-11-10"), paidAmount: 800 }),
    );
    db.financialSettlement.count.mockResolvedValue(0);
    db.financialSettlement.findMany.mockResolvedValueOnce([
      { kind: "pagamento", amount: 800, settledAt: day("2026-11-10") },
    ]);

    await expect(
      createSettlement(5, TENANT, input({ amount: 300 }), 1),
    ).rejects.toMatchObject({ status: 409 });

    expect(db.financialSettlement.create).toHaveBeenCalledTimes(1);
    expect(db.financialSettlement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        kind: "pagamento",
        amount: 800,
        tenantId: TENANT,
      }),
    });
  });

  it("juros geram lançamento acompanhante de receita financeira já pago", async () => {
    db.financialSettlement.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(settlementRow({ kind: "juros", amount: 50 }));
    db.financialEntry.findFirst.mockResolvedValue(entry());
    db.financialSettlement.findMany.mockResolvedValue([]);
    db.financialEntry.create.mockResolvedValue({ id: 88 });

    await createSettlement(5, TENANT, input({ kind: "juros", amount: 50 }), 1);

    expect(db.financialEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: TENANT,
        type: "receita",
        nature: "receita_financeira",
        amount: 50,
        paidAmount: 50,
      }),
    });
    expect(db.financialSettlement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ companionEntryId: 88, kind: "juros" }),
    });
  });

  it("conta de outro escritório ou inativa é recusada antes da transação", async () => {
    db.financialSettlement.findFirst.mockResolvedValue(null);
    db.financialAccount.findFirst.mockResolvedValue(null);
    await expect(
      createSettlement(5, TENANT, input({ accountId: 3 }), 1),
    ).rejects.toMatchObject({ status: 404 });
    expect(db.financialAccount.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 3, tenantId: TENANT, active: true },
      }),
    );
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("reverseSettlement", () => {
  it("estorno de desconto devolve o valor e limpa o original", async () => {
    db.financialSettlement.findFirst
      .mockResolvedValueOnce({ financialEntryId: 5 })
      .mockResolvedValueOnce(settlementRow({ kind: "desconto", amount: 200 }))
      .mockResolvedValueOnce(settlementRow({ kind: "desconto", amount: 200 }));
    db.financialEntry.findFirst.mockResolvedValue(
      entry({ amount: 800, originalAmount: 1000 }),
    );
    db.financialSettlement.findMany.mockResolvedValue([]);

    await reverseSettlement(70, TENANT, "lançado por engano", 1);

    expect(db.financialSettlement.update).toHaveBeenCalledWith({
      where: { id: 70 },
      data: expect.objectContaining({
        reverseReason: "lançado por engano",
        reversedById: 1,
      }),
    });
    expect(db.financialEntry.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: expect.objectContaining({
        amount: 1000,
        originalAmount: null,
        paidAt: null,
      }),
    });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "SETTLE_REVERSE" }),
      db,
    );
  });

  it("estorno repetido é conflito e não grava", async () => {
    db.financialSettlement.findFirst
      .mockResolvedValueOnce({ financialEntryId: 5 })
      .mockResolvedValueOnce(settlementRow({ reversedAt: new Date() }));
    db.financialEntry.findFirst.mockResolvedValue(entry());
    await expect(
      reverseSettlement(70, TENANT, "de novo", 1),
    ).rejects.toMatchObject({
      status: 409,
    });
    expect(db.financialSettlement.update).not.toHaveBeenCalled();
  });

  it("liquidação de outro escritório: 404", async () => {
    db.financialSettlement.findFirst.mockResolvedValue(null);
    await expect(
      reverseSettlement(70, TENANT, "motivo", 1),
    ).rejects.toMatchObject({
      status: 404,
    });
  });
});
