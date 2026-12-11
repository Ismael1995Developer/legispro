import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyLegacyBackfill,
  checkSettlementCache,
  previewLegacyBackfill,
} from "./settlement-backfill";
import { ensureLegacySettlement } from "./settlement-legacy";

const TENANT = "tenant-a";
const paidAt = new Date("2026-10-05T12:00:00Z");

function makeDb() {
  const db = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn(),
    financialEntry: { findMany: vi.fn(), findFirst: vi.fn() },
    financialSettlement: { count: vi.fn(), create: vi.fn() },
  };
  db.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn(db),
  );
  return db;
}

describe("ensureLegacySettlement", () => {
  it("paidAmount nulo com paidAt = integral; só cria se não houver nenhuma", async () => {
    const db = makeDb();
    db.financialSettlement.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);
    const entry = {
      id: 1,
      tenantId: TENANT,
      paidAt,
      paidAmount: null,
      amount: 750,
      paymentMethod: "pix",
    };
    expect(await ensureLegacySettlement(db as never, entry, null)).toBe(true);
    expect(await ensureLegacySettlement(db as never, entry, null)).toBe(false);
    expect(db.financialSettlement.create).toHaveBeenCalledTimes(1);
    expect(db.financialSettlement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        amount: 750,
        settledAt: paidAt,
        kind: "pagamento",
      }),
    });
  });

  it("título em aberto ou sem escritório não ganha liquidação", async () => {
    const db = makeDb();
    const base = { id: 1, paidAmount: null, amount: 1, paymentMethod: null };
    expect(
      await ensureLegacySettlement(
        db as never,
        { ...base, tenantId: TENANT, paidAt: null },
        null,
      ),
    ).toBe(false);
    expect(
      await ensureLegacySettlement(
        db as never,
        { ...base, tenantId: null, paidAt },
        null,
      ),
    ).toBe(false);
    expect(db.financialSettlement.count).not.toHaveBeenCalled();
  });
});

describe("backfill em lote", () => {
  let db: ReturnType<typeof makeDb>;
  beforeEach(() => {
    db = makeDb();
  });

  it("prévia soma em centavos (parcial usa paidAmount)", async () => {
    db.financialEntry.findMany.mockResolvedValue([
      {
        id: 1,
        tenantId: TENANT,
        paidAt,
        paidAmount: null,
        amount: 100.1,
        paymentMethod: null,
      },
      {
        id: 2,
        tenantId: TENANT,
        paidAt,
        paidAmount: 40.05,
        amount: 90,
        paymentMethod: null,
      },
    ]);
    expect(await previewLegacyBackfill(db as never, TENANT)).toEqual({
      pending: 2,
      pendingCents: 14015,
    });
    expect(db.financialEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId: TENANT,
          paidAt: { not: null },
          settlements: { none: {} },
        },
      }),
    );
  });

  it("aplica título a título com lock e para quando não sobra pendência", async () => {
    db.financialEntry.findMany
      .mockResolvedValueOnce([{ id: 3 }, { id: 4 }])
      .mockResolvedValueOnce([]);
    db.financialEntry.findFirst.mockImplementation(async ({ where }) => ({
      id: where.id,
      tenantId: TENANT,
      paidAt,
      paidAmount: null,
      amount: 10,
      paymentMethod: null,
    }));
    db.financialSettlement.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);

    expect(await applyLegacyBackfill(db as never, TENANT)).toEqual({
      created: 1,
    });
    expect(db.$queryRaw).toHaveBeenCalledTimes(2);
    expect(db.financialEntry.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { gt: 4 } }),
      }),
    );
  });

  it("conferência aponta só o título cujo cache diverge", async () => {
    db.financialEntry.findMany.mockResolvedValue([
      {
        id: 1,
        paidAt,
        paidAmount: null,
        amount: 100,
        settlements: [{ amount: 100 }],
      },
      {
        id: 2,
        paidAt,
        paidAmount: 30,
        amount: 100,
        settlements: [{ amount: 20 }, { amount: 10 }],
      },
      { id: 3, paidAt: null, paidAmount: null, amount: 100, settlements: [] },
      {
        id: 4,
        paidAt,
        paidAmount: 50,
        amount: 100,
        settlements: [{ amount: 40 }],
      },
    ]);
    expect(await checkSettlementCache(db as never, TENANT)).toEqual({
      checked: 4,
      divergent: [4],
    });
  });
});
