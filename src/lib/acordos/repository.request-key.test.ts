/**
 * Idempotência da criação de acordo: o reenvio com a mesma `requestKey`
 * devolve o acordo existente ANTES dos avisos de duplicidade (senão o acordo
 * gravado apareceria como duplicado de si mesmo) e sem abrir transação.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  client: { findFirst: vi.fn() },
  process: { findFirst: vi.fn() },
  tenantMembership: { findMany: vi.fn() },
  agreement: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  financialEntry: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));

const { createAgreement } = await import("./repository");

const TENANT = "tenant-a";
const KEY = "fedcba9876543210fedcba9876543210"; // gitleaks:allow
const at = new Date("2027-01-10T12:00:00Z");

const stored = {
  id: 5,
  agreementNumber: "ACD-0005",
  type: "receita",
  notes: null,
  clientId: 1,
  client: { name: "Cliente Fictício", company: null },
  processId: null,
  process: null,
  responsibleId: null,
  responsible: null,
  createdAt: at,
  updatedAt: at,
  installments: [],
};

describe("createAgreement com requestKey", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.client.findFirst.mockResolvedValue({ id: 1 });
  });

  it("reenvio devolve o acordo existente sem avisos e sem transação", async () => {
    db.agreement.findFirst
      .mockResolvedValueOnce({ id: 5 })
      .mockResolvedValueOnce(stored);

    const result = await createAgreement(
      { clientId: 1, installments: [], requestKey: KEY } as never,
      TENANT,
      10,
    );

    expect(result.id).toBe(5);
    expect(db.agreement.findFirst).toHaveBeenNthCalledWith(1, {
      where: { tenantId: TENANT, requestKey: KEY },
      select: { id: true },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.agreement.findMany).not.toHaveBeenCalled();
    expect(db.financialEntry.findMany).not.toHaveBeenCalled();
  });

  it("corrida perdida no UNIQUE da chave devolve o acordo vencedor", async () => {
    db.agreement.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 5 })
      .mockResolvedValueOnce(stored);
    db.$transaction.mockRejectedValue(
      Object.assign(new Error("unique"), {
        code: "P2002",
        meta: { target: ["tenantId", "requestKey"] },
      }),
    );

    const result = await createAgreement(
      {
        clientId: 1,
        agreementNumber: "ACD-0005",
        installments: [],
        requestKey: KEY,
      } as never,
      TENANT,
      10,
      { skipWarnings: true },
    );

    expect(result.id).toBe(5);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });
});
