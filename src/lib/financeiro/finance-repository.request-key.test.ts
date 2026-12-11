/**
 * Idempotência da criação de lançamentos: a mesma `requestKey` devolve o
 * que já foi gravado (simples ou título parcelado inteiro), sempre filtrando
 * pelo escritório, e a corrida perdida no UNIQUE vira replay.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  financialEntry: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  client: { findFirst: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/audit", () => ({
  recordAudit: vi.fn().mockResolvedValue(undefined),
}));

const { createEntries } = await import("./finance-repository");

const TENANT = "tenant-a";
const KEY = "0123456789abcdef0123456789abcdef"; // gitleaks:allow

function row(id: number, extra: Record<string, unknown> = {}) {
  const at = new Date("2027-01-10T12:00:00Z");
  return {
    id,
    tenantId: TENANT,
    type: "receita",
    description: "Consulta",
    category: "consulta",
    amount: 300,
    paidAmount: null,
    dueDate: at,
    paidAt: null,
    canceledAt: null,
    canceledPaidAt: null,
    canceledPaidAmount: null,
    competenceMonth: null,
    serviceDate: null,
    fiscalCompetenceMonth: null,
    invoiceIssuedAt: null,
    nature: null,
    requestKey: KEY,
    installmentGroupId: null,
    installmentNumber: null,
    createdAt: at,
    updatedAt: at,
    client: null,
    process: null,
    agreementInstallment: null,
    ...extra,
  };
}

const input = {
  type: "receita",
  description: "Consulta",
  amount: 300,
  dueDate: "2027-01-10",
  requestKey: KEY,
} as never;

describe("createEntries com requestKey", () => {
  beforeEach(() => vi.resetAllMocks());

  it("reenvio devolve o lançamento existente sem gravar nada", async () => {
    db.financialEntry.findFirst.mockResolvedValue(row(7));

    const result = await createEntries(input, TENANT, 1, db as never);

    expect(result.map((e) => e.id)).toEqual([7]);
    expect(result[0]).not.toHaveProperty("requestKey");
    expect(result[0]?.effectiveNature).toBe("receita_honorario");
    expect(db.financialEntry.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: TENANT, requestKey: KEY },
      }),
    );
    expect(db.financialEntry.create).not.toHaveBeenCalled();
    expect(db.client.findFirst).not.toHaveBeenCalled();
  });

  it("título parcelado: a chave na parcela 1 devolve todas as parcelas", async () => {
    db.financialEntry.findFirst.mockResolvedValue(
      row(10, { installmentGroupId: "g1", installmentNumber: 1 }),
    );
    db.financialEntry.findMany.mockResolvedValue([
      row(10, { installmentGroupId: "g1", installmentNumber: 1 }),
      row(11, {
        installmentGroupId: "g1",
        installmentNumber: 2,
        requestKey: null,
      }),
    ]);

    const result = await createEntries(input, TENANT, 1, db as never);

    expect(result.map((e) => e.id)).toEqual([10, 11]);
    expect(db.financialEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: TENANT, installmentGroupId: "g1" },
      }),
    );
  });

  it("sem escritório a chave é ignorada (nunca busca entre tenants)", async () => {
    db.client.findFirst.mockResolvedValue(null);
    await expect(
      createEntries(
        { ...(input as object), clientId: 99 } as never,
        null,
        1,
        db as never,
        { skipWarnings: true },
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(db.financialEntry.findFirst).not.toHaveBeenCalled();
  });

  it("corrida perdida no UNIQUE da chave vira replay do vencedor", async () => {
    db.financialEntry.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(row(21));
    db.financialEntry.create.mockRejectedValue(
      Object.assign(new Error("unique"), {
        code: "P2002",
        meta: { target: ["tenantId", "requestKey"] },
      }),
    );

    const result = await createEntries(input, TENANT, 1, db as never, {
      skipWarnings: true,
    });

    expect(result.map((e) => e.id)).toEqual([21]);
  });

  it("outro P2002 (não da chave) continua erro", async () => {
    db.financialEntry.findFirst.mockResolvedValue(null);
    db.financialEntry.create.mockRejectedValue(
      Object.assign(new Error("unique"), {
        code: "P2002",
        meta: { target: ["recurrenceId", "recurrencePeriod"] },
      }),
    );

    await expect(
      createEntries(input, TENANT, 1, db as never, { skipWarnings: true }),
    ).rejects.toThrow("unique");
  });
});
