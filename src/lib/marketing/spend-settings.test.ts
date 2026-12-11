import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => {
  const tx = {
    setting: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  return {
    tx,
    prisma: {
      setting: { findFirst: vi.fn() },
      auditLog: { create: vi.fn() },
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    },
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: db.prisma }));

const { getMetaSpendInFinance, setMetaSpendInFinance } =
  await import("./spend-settings");
const KEY = "marketing.meta_spend_in_finance";

describe("spend-settings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lê só do tenant informado; ausente = false", async () => {
    db.prisma.setting.findFirst.mockResolvedValue(null);
    expect(await getMetaSpendInFinance("t1")).toBe(false);
    expect(db.prisma.setting.findFirst.mock.calls[0]![0].where).toEqual({
      tenantId: "t1",
      key: KEY,
    });
    db.prisma.setting.findFirst.mockResolvedValue({ value: "true" });
    expect(await getMetaSpendInFinance("t1")).toBe(true);
  });

  it("cria a chave do tenant e audita na mesma transação", async () => {
    db.tx.setting.findFirst.mockResolvedValue(null);
    await setMetaSpendInFinance("t1", true, 7);
    expect(db.tx.setting.create).toHaveBeenCalledWith({
      data: { tenantId: "t1", key: KEY, value: "true" },
    });
    expect(db.tx.auditLog.create.mock.calls[0]![0].data).toMatchObject({
      actorId: 7,
      tenantId: "t1",
      entityType: "Setting",
      changes: { from: false, to: true },
    });
    expect(db.prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("atualiza a linha existente do próprio tenant", async () => {
    db.tx.setting.findFirst.mockResolvedValue({ id: 3, value: "true" });
    await setMetaSpendInFinance("t1", false, 7);
    expect(db.tx.setting.findFirst.mock.calls[0]![0].where).toEqual({
      tenantId: "t1",
      key: KEY,
    });
    expect(db.tx.setting.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { value: "false" },
    });
    expect(db.tx.auditLog.create.mock.calls[0]![0].data.changes).toEqual({
      from: true,
      to: false,
    });
  });
});
