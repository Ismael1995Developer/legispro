import { describe, expect, it } from "vitest";
import {
  AgreementPlanError,
  planAgreementInstallments,
  planTotal,
} from "./plan";
import {
  agreementClientAmount,
  asAgreementDirection,
  installmentEntryShape,
} from "./direction";

describe("planAgreementInstallments", () => {
  it("por total: centavos que sobram vão na última e a soma fecha", () => {
    const rows = planAgreementInstallments({
      mode: "por_total",
      total: 1000,
      count: 3,
      firstDueDate: "2027-01-31",
      frequency: "monthly",
    });
    expect(rows.map((r) => r.baseAmount)).toEqual([333.33, 333.33, 333.34]);
    expect(planTotal(rows)).toBe(1000);
    expect(rows.map((r) => r.dueDate)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
  });

  it("entrada sai do total antes da divisão e vem primeiro com data própria", () => {
    const rows = planAgreementInstallments({
      mode: "por_total",
      total: 10000,
      count: 4,
      firstDueDate: "2027-02-10",
      frequency: "monthly",
      downPayment: { amount: 2000, dueDate: "2027-01-05" },
    });
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({
      isDownPayment: true,
      baseAmount: 2000,
      dueDate: "2027-01-05",
    });
    expect(
      rows.slice(1).every((r) => r.baseAmount === 2000 && !r.isDownPayment),
    ).toBe(true);
    expect(planTotal(rows)).toBe(10000);
  });

  it("por parcela: total é consequência; entrada soma por fora", () => {
    const rows = planAgreementInstallments({
      mode: "por_parcela",
      amount: 500,
      count: 2,
      firstDueDate: "2027-03-01",
      frequency: "fortnightly",
      downPayment: { amount: 100, dueDate: "2027-02-20" },
    });
    expect(planTotal(rows)).toBe(1100);
    expect(rows[2]!.dueDate).toBe("2027-03-15");
  });

  it("parcelamento atravessando o exercício mantém o dia-base", () => {
    const rows = planAgreementInstallments({
      mode: "por_parcela",
      amount: 100,
      count: 3,
      firstDueDate: "2026-11-30",
      frequency: "monthly",
    });
    expect(rows.map((r) => r.dueDate)).toEqual([
      "2026-11-30",
      "2026-12-30",
      "2027-01-30",
    ]);
  });

  it("recusa entrada que consome o total, contagem zero e entrada sem data", () => {
    expect(() =>
      planAgreementInstallments({
        mode: "por_total",
        total: 100,
        count: 2,
        firstDueDate: "2027-01-01",
        frequency: "monthly",
        downPayment: { amount: 100, dueDate: "2027-01-01" },
      }),
    ).toThrow(AgreementPlanError);
    expect(() =>
      planAgreementInstallments({
        mode: "por_parcela",
        amount: 1,
        count: 0,
        firstDueDate: "2027-01-01",
        frequency: "monthly",
      }),
    ).toThrow(AgreementPlanError);
    expect(() =>
      planAgreementInstallments({
        mode: "por_parcela",
        amount: 1,
        count: 1,
        firstDueDate: "2027-01-01",
        frequency: "monthly",
        downPayment: { amount: 10, dueDate: "" },
      }),
    ).toThrow(AgreementPlanError);
  });
});

describe("direção do acordo", () => {
  it("legado sem direção é a receber", () => {
    expect(asAgreementDirection(undefined)).toBe("receber");
    expect(asAgreementDirection("pagar")).toBe("pagar");
  });

  it("a pagar nunca gera repasse ao cliente", () => {
    expect(agreementClientAmount("receber", 1000, 300)).toBe(700);
    expect(agreementClientAmount("pagar", 1000, 0)).toBe(0);
    expect(agreementClientAmount("sem_impacto", 1000, 0)).toBe(0);
  });

  it("forma do lançamento por direção", () => {
    expect(
      installmentEntryShape("pagar", { feeAmount: 0, succumbencyFeeAmount: 0 }),
    ).toEqual({
      type: "despesa",
      nature: "despesa_operacional",
      category: "outros",
    });
    expect(
      installmentEntryShape("receber", {
        feeAmount: 0,
        succumbencyFeeAmount: 50,
      }),
    ).toMatchObject({
      type: "receita",
      nature: "receita_honorario",
      category: "honorarios_sucumbenciais",
    });
    expect(
      installmentEntryShape("receber", {
        feeAmount: 0,
        succumbencyFeeAmount: 0,
      }).category,
    ).toBe("honorarios_contratuais");
  });
});
