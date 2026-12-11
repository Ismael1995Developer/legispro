import { beforeEach, describe, expect, it, vi } from "vitest";
import ruleFile from "../../../prisma/tax-rules/simples-anexo-iv.json";
import { startOfDateOnlyDay } from "@/lib/datas";

const db = vi.hoisted(() => ({
  tenantTaxProfile: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  taxRuleSet: { findMany: vi.fn() },
  taxPeriodAssessment: {
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findMany: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
  },
  financialEntry: { findMany: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
const audit = vi.hoisted(() => ({ recordAudit: vi.fn() }));
vi.mock("@/lib/audit", () => audit);

import {
  closeAssessment,
  computePeriod,
  createProfile,
  markPreviouslyTaxed,
  reopenAssessment,
  saveAssessment,
} from "./service";

const T = "tenant-teste";
const d = (key: string) => startOfDateOnlyDay(key);
const noon = (key: string) => new Date(`${key}T15:00:00.000Z`);

function profile(over: Record<string, unknown> = {}) {
  return {
    id: 1,
    tenantId: T,
    regime: "simples_iv",
    mode: "estimativa",
    uf: null,
    municipality: null,
    ibsCbsCollection: "a_confirmar",
    ibsCbsRatePercent: null,
    reservePercent: null,
    art127Eligible: false,
    art127ConfirmedAt: null,
    art127ValidFrom: null,
    art127ValidTo: null,
    openedAt: d("2020-01-01"),
    priorMonthlyRevenue: null,
    validFrom: d("2027-01-01"),
    validTo: null,
    createdById: 1,
    createdAt: new Date(),
    ...over,
  };
}

/** Receita fictícia de honorários com competência fiscal no mês. */
function revenue(id: number, month: string, amount: number) {
  return {
    id,
    type: "receita",
    nature: "receita_honorario",
    category: "honorarios_contratuais",
    partnerLawyerId: null,
    partnerPayoutInstallmentId: null,
    amount,
    originalAmount: null,
    fiscalStatus: null,
    fiscalCompetenceMonth: d(`${month}-01`),
    invoiceIssuedAt: null,
    serviceDate: null,
    competenceMonth: null,
    dueDate: noon(`${month}-10`),
    paidAt: null,
    paidAmount: null,
    canceledAt: null,
    agreementInstallment: null,
    settlements: [],
  };
}

const publishedRules = ruleFile.rules.map((r, i) => ({
  id: i + 1,
  code: r.code,
  version: r.version,
  status: "publicado",
  validFrom: d(r.validFrom),
  validTo: r.validTo ? d(r.validTo) : null,
  brackets: r.brackets,
}));

/** RBT12 de 180 mil (15 mil/mês em 2026, informado pelo contador). */
const prior2026 = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => [
    `2026-${String(i + 1).padStart(2, "0")}`,
    15000,
  ]),
);

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((fn: (tx: typeof db) => unknown) =>
    fn(db),
  );
  db.financialEntry.findMany.mockResolvedValue([]);
  db.taxRuleSet.findMany.mockResolvedValue([]);
  db.$queryRaw.mockResolvedValue([]);
});

describe("computePeriod", () => {
  it("sem perfil pede o cadastro", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(null);
    const r = await computePeriod(T, "2027-01");
    expect(r.status).toBe("sem_perfil");
  });

  it("reserva percentual sobre a base do mês", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({ mode: "reserva_percentual", reservePercent: 6 }),
    );
    db.financialEntry.findMany.mockResolvedValue([
      revenue(10, "2027-01", 10000),
    ]);
    const r = await computePeriod(T, "2027-01");
    expect(r.status === "ok" && r.estimated).toBe(600);
    expect(r.status === "ok" && r.revenue).toBe(10000);
  });

  it("estimativa Anexo IV com regra publicada e RBT12 informado", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({ priorMonthlyRevenue: prior2026 }),
    );
    db.taxRuleSet.findMany.mockResolvedValue(publishedRules);
    db.financialEntry.findMany.mockResolvedValue([
      revenue(10, "2027-01", 10000),
    ]);
    const r = await computePeriod(T, "2027-01");
    if (r.status !== "ok") throw new Error("esperado ok");
    expect(r.rbt12).toBe(180000);
    expect(r.effectiveRate).toBeCloseTo(0.045, 6);
    expect(r.estimated).toBe(450);
    expect(r.ruleSetId).toBe(1);
    expect(r.snapshot.overriddenMonths).toHaveLength(12);
  });

  it("sem regra publicada: dados insuficientes, sem valor inventado", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({ priorMonthlyRevenue: prior2026 }),
    );
    db.financialEntry.findMany.mockResolvedValue([
      revenue(10, "2027-01", 10000),
    ]);
    const r = await computePeriod(T, "2027-01");
    if (r.status !== "ok") throw new Error("esperado ok");
    expect(r.estimated).toBeNull();
    expect(r.reasons[0]).toMatch(/percentual do contador/);
  });

  it("IBS/CBS por fora soma ao DAS com redução do art. 127 só no IBS/CBS", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({
        regime: "simples_iv_ibs_cbs_fora",
        ibsCbsCollection: "fora",
        ibsCbsRatePercent: 10,
        art127Eligible: true,
        art127ConfirmedAt: d("2026-12-01"),
        priorMonthlyRevenue: prior2026,
      }),
    );
    db.taxRuleSet.findMany.mockResolvedValue(publishedRules);
    db.financialEntry.findMany.mockResolvedValue([
      revenue(10, "2027-01", 10000),
    ]);
    const r = await computePeriod(T, "2027-01");
    // DAS 450 (sem redução) + IBS/CBS 10% × 70% = 700
    expect(r.status === "ok" && r.estimated).toBe(1150);
  });

  it("apurado pelo contador: sem estimativa", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({ mode: "apurado_contador" }),
    );
    const r = await computePeriod(T, "2027-01");
    expect(r.status === "ok" && r.estimated).toBeNull();
  });

  it("só consulta lançamentos do próprio escritório", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({ mode: "apurado_contador" }),
    );
    await computePeriod(T, "2027-01");
    expect(db.financialEntry.findMany.mock.calls[0]![0].where.tenantId).toBe(T);
  });
});

describe("saveAssessment", () => {
  it("apuração fechada não é recalculada nem com nova versão de regra", async () => {
    db.taxPeriodAssessment.findUnique.mockResolvedValue({
      id: 5,
      status: "fechado",
    });
    db.taxRuleSet.findMany.mockResolvedValue(
      publishedRules.map((r) => ({ ...r, version: r.version + 10 })),
    );
    await expect(saveAssessment(T, "2027-01", {}, 1)).rejects.toMatchObject({
      status: 409,
    });
    expect(db.taxPeriodAssessment.upsert).not.toHaveBeenCalled();
  });

  it("grava snapshot, estimado e o valor do contador", async () => {
    db.taxPeriodAssessment.findUnique.mockResolvedValue(null);
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({ mode: "reserva_percentual", reservePercent: 6 }),
    );
    db.financialEntry.findMany.mockResolvedValue([
      revenue(10, "2027-01", 10000),
    ]);
    db.taxPeriodAssessment.upsert.mockImplementation(({ create }) => ({
      id: 7,
      ...create,
      status: "aberto",
      closedAt: null,
      reopenReason: null,
      paymentEntryId: null,
    }));
    const dto = await saveAssessment(T, "2027-01", { assessedAmount: 580 }, 1);
    const call = db.taxPeriodAssessment.upsert.mock.calls[0]![0];
    expect(call.where.tenantId_periodMonth.tenantId).toBe(T);
    expect(call.create.snapshot.profile.id).toBe(1);
    expect(dto.estimatedAmount).toBe(600);
    expect(dto.assessedAmount).toBe(580);
    expect(audit.recordAudit.mock.calls[0]![1]).toBe(db);
  });

  it("fechada por outra requisição durante o cálculo: 409 sob o lock", async () => {
    db.taxPeriodAssessment.findUnique.mockResolvedValue(null);
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({ mode: "reserva_percentual", reservePercent: 6 }),
    );
    db.$queryRaw.mockResolvedValue([{ id: 7 }]);
    db.taxPeriodAssessment.findUniqueOrThrow.mockResolvedValue({
      id: 7,
      status: "fechado",
    });
    await expect(saveAssessment(T, "2027-01", {}, 1)).rejects.toMatchObject({
      status: 409,
    });
    expect(db.taxPeriodAssessment.upsert).not.toHaveBeenCalled();
  });
});

describe("closeAssessment / reopenAssessment", () => {
  const open = {
    id: 7,
    tenantId: T,
    periodMonth: d("2027-01-01"),
    mode: "estimativa",
    status: "aberto",
    snapshot: { reasons: [] },
    revenueBase: 10000,
    rbt12: 180000,
    effectiveRate: 0.045,
    estimatedAmount: 450,
    assessedAmount: 470,
    dueDate: null,
    paymentEntryId: null,
    closedAt: null,
    reopenReason: null,
  };

  it("fecha gerando título de imposto com o valor apurado", async () => {
    db.$queryRaw.mockResolvedValue([{ id: 7 }]);
    db.taxPeriodAssessment.findUniqueOrThrow.mockResolvedValue(open);
    db.financialEntry.create.mockResolvedValue({ id: 99 });
    db.taxPeriodAssessment.update.mockImplementation(({ data }) => ({
      ...open,
      ...data,
    }));
    const dto = await closeAssessment(
      T,
      "2027-01",
      { createPaymentEntry: true },
      1,
    );
    const entry = db.financialEntry.create.mock.calls[0]![0].data;
    expect(entry).toMatchObject({
      tenantId: T,
      type: "despesa",
      nature: "imposto",
      amount: 470,
    });
    expect(dto.status).toBe("fechado");
    expect(dto.paymentEntryId).toBe(99);
    expect(dto.dueDate).toBe("2027-02-20");
  });

  it("não fecha duas vezes", async () => {
    db.$queryRaw.mockResolvedValue([{ id: 7 }]);
    db.taxPeriodAssessment.findUniqueOrThrow.mockResolvedValue({
      ...open,
      status: "fechado",
    });
    await expect(
      closeAssessment(T, "2027-01", { createPaymentEntry: false }, 1),
    ).rejects.toMatchObject({
      status: 409,
    });
  });

  it("reabrir grava motivo e auditoria na mesma transação", async () => {
    db.$queryRaw.mockResolvedValue([{ id: 7 }]);
    db.taxPeriodAssessment.findUniqueOrThrow.mockResolvedValue({
      ...open,
      status: "fechado",
    });
    db.taxPeriodAssessment.update.mockImplementation(({ data }) => ({
      ...open,
      ...data,
    }));
    const dto = await reopenAssessment(
      T,
      "2027-01",
      "Contador corrigiu a base",
      1,
    );
    expect(dto.status).toBe("aberto");
    expect(audit.recordAudit.mock.calls[0]![0].changes).toMatchObject({
      action: "reabrir",
    });
    expect(audit.recordAudit.mock.calls[0]![1]).toBe(db);
  });

  it("reabrir apuração aberta é 409", async () => {
    db.$queryRaw.mockResolvedValue([{ id: 7 }]);
    db.taxPeriodAssessment.findUniqueOrThrow.mockResolvedValue(open);
    await expect(
      reopenAssessment(T, "2027-01", "motivo qualquer", 1),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("createProfile (troca de regime)", () => {
  const input = {
    regime: "presumido" as const,
    mode: "apurado_contador" as const,
    ibsCbsCollection: "a_confirmar" as const,
    art127Eligible: false,
    validFrom: "2028-01-01",
  };

  it("encerra o perfil vigente na véspera", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(profile());
    db.tenantTaxProfile.create.mockImplementation(({ data }) => ({
      ...profile(),
      ...data,
      id: 2,
    }));
    const dto = await createProfile(T, input, 1);
    expect(db.tenantTaxProfile.update.mock.calls[0]![0].data.validTo).toEqual(
      d("2027-12-31"),
    );
    expect(dto.regime).toBe("presumido");
  });

  it("recusa início igual ou anterior ao vigente", async () => {
    db.tenantTaxProfile.findFirst.mockResolvedValue(
      profile({ validFrom: d("2028-01-01") }),
    );
    await expect(createProfile(T, input, 1)).rejects.toMatchObject({
      status: 409,
    });
    expect(db.tenantTaxProfile.create).not.toHaveBeenCalled();
  });
});

describe("markPreviouslyTaxed", () => {
  it("recusa lançamento de outro escritório", async () => {
    db.financialEntry.findMany.mockResolvedValue([
      { id: 1, fiscalStatus: null },
    ]);
    await expect(
      markPreviouslyTaxed(
        T,
        { entryIds: [1, 2], undo: false, accountantConfirmation: true },
        1,
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(db.financialEntry.updateMany).not.toHaveBeenCalled();
  });

  it("marca em lote com auditoria do estado anterior", async () => {
    db.financialEntry.findMany.mockResolvedValue([
      { id: 1, fiscalStatus: null },
      { id: 2, fiscalStatus: "a_reconhecer" },
    ]);
    db.financialEntry.updateMany.mockResolvedValue({ count: 2 });
    const r = await markPreviouslyTaxed(
      T,
      { entryIds: [1, 2, 2], undo: false, accountantConfirmation: true },
      1,
    );
    expect(r.updated).toBe(2);
    expect(db.financialEntry.updateMany.mock.calls[0]![0].where).toMatchObject({
      tenantId: T,
      id: { in: [1, 2] },
    });
    expect(audit.recordAudit.mock.calls[0]![0].changes.before).toHaveLength(2);
  });
});
