import { beforeEach, describe, expect, it, vi } from "vitest";

/** Honorário independente: cliente/contrato/processo conferidos no escritório
 * da sessão antes de gravar; leitura e exclusão sempre por tenantId. */

const db = vi.hoisted(() => ({
  client: { findFirst: vi.fn() },
  contract: { findFirst: vi.fn() },
  process: { findFirst: vi.fn() },
  feeConfiguration: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));

const repo = await import("./client-fee-repository");

const now = new Date("2026-12-01T12:00:00Z");
const row = {
  id: 5,
  processId: null,
  clientId: 3,
  contractId: null,
  tenantId: "t1",
  kind: "exito",
  percentage: 30,
  fixedAmount: null,
  fixedPaymentPlan: null,
  recurringAmount: null,
  recurringFrequency: null,
  recurringStartDate: null,
  recurringEndDate: null,
  recurringOccurrences: null,
  recurringDueDay: null,
  recurringAutoRenew: false,
  hourlyRate: null,
  estimatedHours: null,
  stageLabel: null,
  successBase: "acordo",
  successBaseAmount: 10000,
  isContingent: true,
  notes: null,
  active: true,
  createdAt: now,
  updatedAt: now,
};

describe("client-fee-repository", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("cliente de outro escritório: 404, nada gravado", async () => {
    db.client.findFirst.mockResolvedValue(null);
    await expect(
      repo.createClientFee(
        "t1",
        { clientId: 3, kind: "fixo", fixedAmount: 100 } as never,
        9,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(db.client.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 3, tenantId: "t1" } }),
    );
    expect(db.feeConfiguration.create).not.toHaveBeenCalled();
  });

  it("contrato de outro cliente: 404", async () => {
    db.client.findFirst.mockResolvedValue({ id: 3 });
    db.contract.findFirst.mockResolvedValue(null);
    await expect(
      repo.createClientFee(
        "t1",
        { clientId: 3, contractId: 8, kind: "fixo", fixedAmount: 100 } as never,
        9,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(db.contract.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 8, tenantId: "t1", clientId: 3 },
      }),
    );
  });

  it("cria com tenantId da sessão e devolve estimativa sobre a base informada", async () => {
    db.client.findFirst.mockResolvedValue({ id: 3 });
    db.feeConfiguration.create.mockResolvedValue(row);
    const dto = await repo.createClientFee(
      "t1",
      {
        clientId: 3,
        kind: "exito",
        percentage: 30,
        successBase: "acordo",
        successBaseAmount: 10000,
        isContingent: true,
      } as never,
      9,
    );
    expect(db.feeConfiguration.create.mock.calls[0][0].data).toMatchObject({
      tenantId: "t1",
      clientId: 3,
      processId: null,
      isContingent: true,
    });
    expect(dto.estimatedAmount).toBe(3000);
    expect(dto.isContingent).toBe(true);
  });

  it("excluir honorário de outro escritório: 404", async () => {
    db.feeConfiguration.findFirst.mockResolvedValue(null);
    await expect(repo.deleteClientFee("t1", 5, 9)).rejects.toMatchObject({
      status: 404,
    });
    expect(db.feeConfiguration.findFirst).toHaveBeenCalledWith({
      where: { id: 5, tenantId: "t1", clientId: { not: null } },
    });
    expect(db.feeConfiguration.delete).not.toHaveBeenCalled();
  });
});
