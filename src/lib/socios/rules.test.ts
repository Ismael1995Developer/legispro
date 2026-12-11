import { describe, expect, it } from "vitest";
import {
  aggregateDistributions,
  availableProfitCents,
  computeProLabore,
  defaultGuideDueDate,
  distributionAlert,
  planForCompetence,
  simulateWithdrawal,
  taxReserveCents,
} from "./rules";

describe("computeProLabore", () => {
  it("exemplo do plano: R$ 4.000 → INSS 440, patronal 800, líquido 3.560, custo 4.800", () => {
    expect(
      computeProLabore({
        grossCents: 400000,
        inssRate: 11,
        employerRate: 20,
        irrfCents: 0,
      }),
    ).toEqual({
      grossCents: 400000,
      inssCents: 44000,
      irrfCents: 0,
      employerCents: 80000,
      netCents: 356000,
      officeCostCents: 480000,
    });
  });

  it("teto informado limita só o INSS do sócio; IRRF informado sai do líquido", () => {
    const r = computeProLabore({
      grossCents: 2000000,
      inssRate: 11,
      employerRate: 20,
      irrfCents: 150000,
      inssCeilingCents: 800000,
    });
    expect(r.inssCents).toBe(88000);
    expect(r.employerCents).toBe(400000);
    expect(r.netCents).toBe(2000000 - 88000 - 150000);
    expect(r.grossCents).toBe(r.netCents + r.inssCents + r.irrfCents);
  });

  it("recusa bruto zero e retenção maior que o bruto", () => {
    expect(() =>
      computeProLabore({
        grossCents: 0,
        inssRate: 11,
        employerRate: 20,
        irrfCents: 0,
      }),
    ).toThrow();
    expect(() =>
      computeProLabore({
        grossCents: 10000,
        inssRate: 11,
        employerRate: 20,
        irrfCents: 9500,
      }),
    ).toThrow(/Retenções/);
  });
});

describe("distribuição", () => {
  it("exemplo do plano: duas de R$ 30 mil no mês → R$ 60 mil, retenção R$ 6.000", () => {
    const alert = distributionAlert({
      monthTotalBeforeCents: 3_000_000,
      yearTotalBeforeCents: 3_000_000,
      amountCents: 3_000_000,
    });
    expect(alert).toMatchObject({
      monthTotalCents: 6_000_000,
      exceedsMonthly: true,
      retentionCents: 600_000,
    });
  });

  it("exatamente R$ 50 mil não dispara; alerta anual acima de R$ 600 mil", () => {
    expect(
      distributionAlert({
        monthTotalBeforeCents: 0,
        yearTotalBeforeCents: 0,
        amountCents: 5_000_000,
      }),
    ).toMatchObject({ exceedsMonthly: false, retentionCents: 0 });
    expect(
      distributionAlert({
        monthTotalBeforeCents: 0,
        yearTotalBeforeCents: 59_000_000,
        amountCents: 2_000_000,
      }).exceedsAnnual,
    ).toBe(true);
  });

  it("agrega por sócio e mês e acumula o ano", () => {
    const totals = aggregateDistributions([
      { partnerId: 1, date: "2027-03-02", amountCents: 3_000_000 },
      { partnerId: 1, date: "2027-03-20", amountCents: 3_000_000 },
      { partnerId: 2, date: "2027-03-05", amountCents: 1_000_000 },
      { partnerId: 1, date: "2027-04-01", amountCents: 1_000_000 },
    ]);
    expect(totals).toHaveLength(3);
    expect(totals[0]).toMatchObject({
      partnerId: 1,
      month: "2027-03",
      amountCents: 6_000_000,
    });
    expect(totals[0]!.alert.retentionCents).toBe(600_000);
    expect(totals[1]!.alert.yearTotalCents).toBe(7_000_000);
  });

  it("lucro disponível nunca negativo", () => {
    expect(availableProfitCents(100, 300)).toBe(0);
    expect(availableProfitCents(1000, 300)).toBe(700);
  });
});

describe("simulador e auxiliares", () => {
  it("caixa − compromissos − reservas, sem negativo", () => {
    expect(
      simulateWithdrawal({
        cashCents: 10_000_00,
        futureCommitmentsCents: 3_000_00,
        taxReserveCents: taxReserveCents(20_000_00, 10),
        operationalReserveCents: 1_000_00,
      }).availableCents,
    ).toBe(4_000_00);
    expect(
      simulateWithdrawal({
        cashCents: 100,
        futureCommitmentsCents: 500,
        taxReserveCents: 0,
        operationalReserveCents: 0,
      }).availableCents,
    ).toBe(0);
  });

  it("guia vence dia 20 do mês seguinte, virando o ano", () => {
    expect(defaultGuideDueDate("2027-09")).toBe("2027-10-20");
    expect(defaultGuideDueDate("2027-12")).toBe("2028-01-20");
  });

  it("plano vigente na competência", () => {
    const plans = [
      { id: 1, validFrom: "2027-01-01", validTo: "2027-05-31" },
      { id: 2, validFrom: "2027-06-01", validTo: null },
    ];
    expect(planForCompetence(plans, "2027-03")?.id).toBe(1);
    expect(planForCompetence(plans, "2027-07")?.id).toBe(2);
    expect(planForCompetence(plans, "2026-12")).toBeNull();
  });
});
