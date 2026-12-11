import { describe, expect, it } from "vitest";
import {
  buildReconciliationReport,
  diffReconciliation,
  diffReconciliationRuns,
  type ReconEntry,
} from "./reconciliation";
import { isOutsideResult, resolveEntryNature } from "./nature";

function entry(over: Partial<ReconEntry> & { id: number }): ReconEntry {
  return {
    tenantId: "t1",
    type: "receita",
    category: null,
    amount: 100,
    paidAmount: null,
    paidAt: null,
    canceledAt: null,
    partnerLawyerId: null,
    partnerPayoutInstallmentId: null,
    ...over,
  };
}

describe("natureza do lançamento", () => {
  it("infere por categoria e por vínculo de repasse", () => {
    expect(
      resolveEntryNature({ type: "receita", category: "honorarios_exito" }),
    ).toBe("receita_honorario");
    expect(resolveEntryNature({ type: "despesa", category: "impostos" })).toBe(
      "imposto",
    );
    expect(
      resolveEntryNature({
        type: "despesa",
        category: null,
        partnerLawyerId: 4,
      }),
    ).toBe("repasse_parceiro");
    expect(resolveEntryNature({ type: "despesa", category: "aluguel" })).toBe(
      "despesa_operacional",
    );
  });

  it("natureza gravada incompatível com o tipo é ignorada", () => {
    expect(
      resolveEntryNature({
        type: "receita",
        nature: "pro_labore",
        category: "consulta",
      }),
    ).toBe("receita_honorario");
  });

  it("distribuição, transferência e valor do cliente ficam fora do resultado", () => {
    expect(isOutsideResult("distribuicao_lucro")).toBe(true);
    expect(isOutsideResult("transferencia")).toBe(true);
    expect(isOutsideResult("valor_cliente")).toBe(true);
    expect(isOutsideResult("pro_labore")).toBe(false);
  });
});

describe("relatório de reconciliação", () => {
  it("soma em centavos por natureza e ignora cancelados", () => {
    const report = buildReconciliationReport({
      entries: [
        entry({
          id: 1,
          category: "honorarios_contratuais",
          amount: 0.1,
          paidAmount: 0.1,
          paidAt: new Date(),
        }),
        entry({
          id: 2,
          category: "honorarios_contratuais",
          amount: 0.2,
          paidAmount: 0.2,
          paidAt: new Date(),
        }),
        entry({ id: 3, canceledAt: new Date(), amount: 999 }),
        entry({
          id: 4,
          type: "despesa",
          category: "aluguel",
          amount: 50,
          paidAt: new Date(),
        }),
      ],
      installments: [],
      agreementIdsWithoutInstallments: [],
    });
    expect(report.byNature.receita_honorario).toEqual({
      count: 2,
      amountCents: 30,
      paidCents: 30,
    });
    expect(report.canceled).toBe(1);
    expect(report.paidRevenueCents).toBe(30);
    expect(report.paidExpenseCents).toBe(5000);
  });

  it("aponta anomalias sem expor dados pessoais", () => {
    const report = buildReconciliationReport({
      entries: [
        entry({ id: 10, tenantId: null }),
        entry({ id: 11, amount: 100, paidAmount: 120, paidAt: new Date() }),
        entry({ id: 12, paidAmount: 30 }),
        entry({ id: 14, amount: 50, paidAt: new Date() }),
      ],
      installments: [
        {
          financialEntryId: 11,
          baseAmount: 90,
          adjustmentAmount: 15,
          discountAmount: 5,
          entryAmount: 100,
        },
        {
          financialEntryId: 13,
          baseAmount: 90,
          adjustmentAmount: 0,
          discountAmount: 0,
          entryAmount: 100,
        },
      ],
      agreementIdsWithoutInstallments: [7],
      settledCentsByEntry: new Map([[11, 12000]]),
    });
    expect(report.anomalies.entriesWithoutTenant).toEqual([10]);
    expect(report.anomalies.paidAboveAmount).toEqual([11]);
    expect(report.anomalies.paidWithoutDate).toEqual([12]);
    expect(report.anomalies.installmentAmountMismatch).toEqual([13]);
    expect(report.anomalies.agreementsWithoutInstallments).toEqual([7]);
    expect(report.anomalies.settlementMismatch).toEqual([14]);
  });

  it("diff aponta mudança de totais entre execuções", () => {
    const base = buildReconciliationReport({
      entries: [entry({ id: 1, paidAt: new Date() })],
      installments: [],
      agreementIdsWithoutInstallments: [],
    });
    const after = buildReconciliationReport({
      entries: [entry({ id: 1, paidAt: new Date(), amount: 101 })],
      installments: [],
      agreementIdsWithoutInstallments: [],
    });
    expect(diffReconciliation(base, base)).toEqual([]);
    expect(diffReconciliation(base, after)).toEqual([
      "receita paga (centavos): 10000 -> 10100",
      "natureza receita_outros: 1/10000/10000 -> 1/10100/10100 (qtd/valor/pago)",
    ]);
  });

  it("pró-labore, distribuição e vínculos entre escritórios", () => {
    const ok = {
      id: 1,
      grossCents: 500000,
      netCents: 445000,
      inssCents: 55000,
      irrfCents: 0,
      employerCents: 100000,
      entries: { net: 445000, inss: 55000, irrf: null, employer: 100000 },
    };
    const report = buildReconciliationReport({
      entries: [],
      installments: [],
      agreementIdsWithoutInstallments: [],
      proLaboreEvents: [
        ok,
        { ...ok, id: 2, entries: { ...ok.entries, inss: null } },
        { ...ok, id: 3, netCents: 440000 },
      ],
      distributions: [
        {
          id: 5,
          amountCents: 1000,
          entryAmountCents: 1000,
          entryNature: "distribuicao_lucro",
        },
        {
          id: 6,
          amountCents: 1000,
          entryAmountCents: 900,
          entryNature: "distribuicao_lucro",
        },
        { id: 7, amountCents: 1000, entryAmountCents: 1000, entryNature: null },
      ],
      crossTenantLinks: ["liquidacao:9"],
    });
    expect(report.anomalies.proLaboreMismatch).toEqual([2, 3]);
    expect(report.anomalies.distributionMismatch).toEqual([6, 7]);
    expect(report.anomalies.crossTenantLinks).toEqual(["liquidacao:9"]);
  });

  it("diff por escritório aponta anomalia nova e escritório ausente", () => {
    const clean = buildReconciliationReport({
      entries: [],
      installments: [],
      agreementIdsWithoutInstallments: [],
    });
    const dirty = buildReconciliationReport({
      entries: [],
      installments: [],
      agreementIdsWithoutInstallments: [],
      crossTenantLinks: ["apuracao:1"],
    });
    expect(
      diffReconciliationRuns(
        { tenants: { a: clean } },
        { tenants: { a: clean } },
      ),
    ).toEqual({});
    expect(
      diffReconciliationRuns(
        { tenants: { a: clean, b: clean } },
        { tenants: { a: dirty } },
      ),
    ).toEqual({
      a: ["anomalia crossTenantLinks: 0 -> 1"],
      b: ["escritório ausente na saída depois"],
    });
  });
});
