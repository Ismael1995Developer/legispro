import { beforeEach, describe, expect, it, vi } from "vitest";

/** Pró-labore e distribuição: escopo do escritório, idempotência, títulos
 * com natureza certa (custo = bruto + patronal) e bloqueio acima do lucro. */

const db = vi.hoisted(() => ({
  officePartner: { findFirst: vi.fn() },
  proLaborePlan: { findMany: vi.fn() },
  partnerFinanceSettings: { findUnique: vi.fn() },
  proLaboreEvent: { findFirst: vi.fn(), create: vi.fn() },
  profitDistribution: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
  },
  financialEntry: { create: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
const audit = vi.hoisted(() => ({ recordAudit: vi.fn() }));
vi.mock("@/lib/audit", () => audit);
const overview = vi.hoisted(() => ({ getFinanceOverview: vi.fn() }));
vi.mock("@/lib/financeiro/overview-repository", () => overview);

const service = await import("./service");

const KEY = "0123456789abcdef0123456789abcdef"; // gitleaks:allow
const partner = { id: 4, tenantId: "t1", name: "Sócia Fictícia" };

describe("socios/service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation((fn: (tx: typeof db) => unknown) =>
      fn(db),
    );
    let nextId = 100;
    db.financialEntry.create.mockImplementation(() =>
      Promise.resolve({ id: nextId++ }),
    );
    db.proLaborePlan.findMany.mockResolvedValue([]);
    db.partnerFinanceSettings.findUnique.mockResolvedValue(null);
  });

  describe("createProLaboreEvent", () => {
    const input = {
      partnerId: 4,
      competenceMonth: "2027-09",
      paymentDate: "2027-10-05",
      grossAmount: 4000,
      irrfWithheld: 0,
      requestKey: KEY,
    };

    it("sócio de outro escritório: 404, nada gravado", async () => {
      db.proLaboreEvent.findFirst.mockResolvedValue(null);
      db.officePartner.findFirst.mockResolvedValue(null);
      await expect(
        service.createProLaboreEvent("t1", input, 9),
      ).rejects.toMatchObject({ status: 404 });
      expect(db.officePartner.findFirst).toHaveBeenCalledWith({
        where: { id: 4, tenantId: "t1" },
      });
      expect(db.financialEntry.create).not.toHaveBeenCalled();
    });

    it("gera líquido, INSS e patronal (IRRF zero não vira título) com naturezas da DRE", async () => {
      db.proLaboreEvent.findFirst.mockResolvedValue(null);
      db.officePartner.findFirst.mockResolvedValue(partner);
      db.proLaboreEvent.create.mockResolvedValue({ id: 7 });
      const result = await service.createProLaboreEvent("t1", input, 9);
      const created = db.financialEntry.create.mock.calls.map((c) => c[0].data);
      expect(
        created.map((d) => [d.amount, d.nature, d.tenantId, d.type]),
      ).toEqual([
        [3560, "pro_labore", "t1", "despesa"],
        [440, "pro_labore", "t1", "despesa"],
        [800, "encargo_patronal", "t1", "despesa"],
      ]);
      const proLabore = created
        .filter((d) => d.nature === "pro_labore")
        .reduce((s, d) => s + d.amount, 0);
      expect(proLabore).toBe(4000);
      expect(db.proLaboreEvent.create.mock.calls[0][0].data).toMatchObject({
        grossAmount: 4000,
        inssWithheld: 440,
        employerCharge: 800,
        netAmount: 3560,
        irrfEntryId: null,
      });
      expect(result.event).toMatchObject({ id: 7, officeCostCents: 480000 });
      expect(audit.recordAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: "ProLaboreEvent",
          tenantId: "t1",
        }),
        db,
      );
    });

    it("reenvio com a mesma chave devolve o evento, sem novos títulos", async () => {
      db.proLaboreEvent.findFirst.mockResolvedValueOnce({ id: 7 });
      const result = await service.createProLaboreEvent("t1", input, 9);
      expect(result).toEqual({ event: { id: 7 }, replayed: true });
      expect(db.financialEntry.create).not.toHaveBeenCalled();
    });

    it("competência repetida para o sócio: 409", async () => {
      db.proLaboreEvent.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 3 });
      db.officePartner.findFirst.mockResolvedValue(partner);
      await expect(
        service.createProLaboreEvent("t1", input, 9),
      ).rejects.toMatchObject({ status: 409 });
      expect(db.financialEntry.create).not.toHaveBeenCalled();
    });
  });

  describe("createDistribution", () => {
    const input = {
      partnerId: 4,
      amount: 30000,
      distributionDate: "2027-03-20",
      requestKey: KEY,
    };

    beforeEach(() => {
      db.profitDistribution.findFirst.mockResolvedValue(null);
      db.officePartner.findFirst.mockResolvedValue(partner);
      db.profitDistribution.findMany.mockResolvedValue([
        {
          partnerId: 4,
          amount: 30000,
          distributionDate: new Date("2027-03-02T03:00:00Z"),
        },
      ]);
      db.profitDistribution.create.mockResolvedValue({ id: 11 });
    });

    it("acima do lucro sem confirmação: bloqueia com o disponível", async () => {
      overview.getFinanceOverview.mockResolvedValue({
        dre: { yearToDate: { managementProfit: 50000 } },
      });
      const error = await service
        .createDistribution("t1", input, 9)
        .catch((e) => e);
      expect(error).toBeInstanceOf(service.DistributionAboveProfitError);
      expect(error.availableCents).toBe(2_000_000);
      expect(db.financialEntry.create).not.toHaveBeenCalled();
    });

    it("confirmada: grava marcada, com motivo, e alerta de R$ 6.000 no mês", async () => {
      overview.getFinanceOverview.mockResolvedValue({
        dre: { yearToDate: { managementProfit: 50000 } },
      });
      const result = await service.createDistribution(
        "t1",
        {
          ...input,
          aboveProfitConfirmed: true,
          aboveProfitReason: "Lucro de 2026 ainda não lançado",
        },
        9,
      );
      expect(db.financialEntry.create.mock.calls[0][0].data).toMatchObject({
        nature: "distribuicao_lucro",
        type: "despesa",
        tenantId: "t1",
      });
      expect(db.profitDistribution.create.mock.calls[0][0].data).toMatchObject({
        aboveProfitConfirmed: true,
        aboveProfitReason: "Lucro de 2026 ainda não lançado",
      });
      expect(result.alert).toMatchObject({
        monthTotalCents: 6_000_000,
        retentionCents: 600_000,
      });
      expect(audit.recordAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: "ProfitDistribution",
          changes: expect.objectContaining({
            aboveProfit: true,
            reason: "Lucro de 2026 ainda não lançado",
          }),
        }),
        db,
      );
    });

    it("dentro do lucro: não marca acima do lucro", async () => {
      overview.getFinanceOverview.mockResolvedValue({
        dre: { yearToDate: { managementProfit: 200000 } },
      });
      await service.createDistribution("t1", input, 9);
      expect(db.profitDistribution.create.mock.calls[0][0].data).toMatchObject({
        aboveProfitConfirmed: false,
        aboveProfitReason: null,
      });
    });
  });
});
