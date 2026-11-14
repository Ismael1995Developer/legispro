import { beforeEach, describe, expect, it, vi } from "vitest";

const updateMany = vi.hoisted(() => vi.fn());
const $transaction = vi.hoisted(() =>
  vi.fn(async (cb: (tx: unknown) => unknown) =>
    cb({ dataImportBatch: { updateMany } }),
  ),
);
vi.mock("@/lib/prisma", () => ({
  prisma: { dataImportBatch: { updateMany }, $transaction },
}));
vi.mock("./storage", () => ({ deleteImportFile: vi.fn() }));

import { claimBatchForExecution, claimGroupForExecution } from "./repository";

describe("claimBatchForExecution (Feature-031.4)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("só passa de VALIDATED para PROCESSING numa instrução, no escritório certo", async () => {
    updateMany.mockResolvedValueOnce({ count: 1 });

    await expect(claimBatchForExecution(7, "t1")).resolves.toBe(true);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 7, tenantId: "t1", status: "VALIDATED" },
      data: expect.objectContaining({ status: "PROCESSING" }),
    });
  });

  it("o segundo pedido (lote já em PROCESSING) não reivindica", async () => {
    updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const results = await Promise.all([
      claimBatchForExecution(7, "t1"),
      claimBatchForExecution(7, "t1"),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
  });
});

describe("claimGroupForExecution (Feature-031.4)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reivindica as 3 planilhas juntas", async () => {
    updateMany.mockResolvedValueOnce({ count: 3 });
    await expect(claimGroupForExecution("g1", "t1", 3)).resolves.toBe(true);
    expect(updateMany).toHaveBeenCalledWith({
      where: { groupId: "g1", tenantId: "t1", status: "VALIDATED" },
      data: expect.objectContaining({ status: "PROCESSING" }),
    });
  });

  it("se alguma planilha já foi reivindicada, desfaz tudo e devolve false", async () => {
    updateMany.mockResolvedValueOnce({ count: 2 });
    await expect(claimGroupForExecution("g1", "t1", 3)).resolves.toBe(false);
  });
});
