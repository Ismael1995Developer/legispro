import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLIENT_CASE_RECEIPT_SOURCE,
  syncClientCaseReceipt,
} from "./client-case-receipt";

const clientCaseReceipt = {
  upsert: vi.fn(),
  deleteMany: vi.fn(),
};
const tx = { clientCaseReceipt } as never;

const baseInput = {
  sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
  sourceId: 42,
  agreementInstallmentId: 42,
  clientId: 7,
  processId: null,
  dueDate: new Date("2026-09-05T15:00:00.000Z"),
  paidAt: null,
  canceledAt: null,
};

describe("syncClientCaseReceipt", () => {
  beforeEach(() => vi.clearAllMocks());

  it("faz upsert chaveado por (sourceType, sourceId) — nunca cria dois registros para a mesma origem", async () => {
    await syncClientCaseReceipt(tx, { ...baseInput, clientAmount: 21000 });

    expect(clientCaseReceipt.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sourceType_sourceId: {
            sourceType: "AGREEMENT_INSTALLMENT",
            sourceId: 42,
          },
        },
      }),
    );
    expect(clientCaseReceipt.deleteMany).not.toHaveBeenCalled();
  });

  it("valor do cliente <= 0 remove o recebimento em vez de gravar zero", async () => {
    await syncClientCaseReceipt(tx, { ...baseInput, clientAmount: 0 });

    expect(clientCaseReceipt.deleteMany).toHaveBeenCalledWith({
      where: { sourceType: "AGREEMENT_INSTALLMENT", sourceId: 42 },
    });
    expect(clientCaseReceipt.upsert).not.toHaveBeenCalled();
  });

  it("espelha paidAt/canceledAt da origem no recebimento do cliente", async () => {
    const paidAt = new Date("2026-09-10T12:00:00.000Z");
    await syncClientCaseReceipt(tx, {
      ...baseInput,
      clientAmount: 21000,
      paidAt,
    });

    expect(clientCaseReceipt.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ paidAt }),
        create: expect.objectContaining({ paidAt }),
      }),
    );
  });
});
