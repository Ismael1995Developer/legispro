import { describe, expect, it } from "vitest";
import {
  currentPlan,
  previewDistributionAlert,
  previewProLabore,
  type PartnersSummaryView,
} from "./socios-client";

const summary = {
  year: "2027",
  distributions: [
    {
      partnerId: 1,
      month: "2027-03",
      amount: 30000,
      exceedsMonthly: false,
      retention: 0,
      yearTotal: 30000,
      exceedsAnnual: false,
    },
  ],
} as unknown as PartnersSummaryView;

describe("socios-client", () => {
  it("prévia do pró-labore usa as alíquotas do plano e devolve null sem bruto", () => {
    const plan = {
      id: 1,
      mode: "fixo",
      amount: 4000,
      referencePercent: null,
      referenceLabel: null,
      inssRate: 11,
      employerRate: 20,
      validFrom: "2027-01-01",
      validTo: null,
    };
    expect(
      previewProLabore({ gross: 4000, irrf: 0, plan, inssCeiling: null })
        ?.netCents,
    ).toBe(356000);
    expect(
      previewProLabore({ gross: 0, irrf: 0, plan, inssCeiling: null }),
    ).toBeNull();
  });

  it("prévia do alerta soma o que o sócio já recebeu no mês", () => {
    expect(
      previewDistributionAlert(summary, 1, "2027-03-25", 30000),
    ).toMatchObject({ exceedsMonthly: true, retentionCents: 600000 });
    expect(
      previewDistributionAlert(summary, 2, "2027-03-25", 30000)?.exceedsMonthly,
    ).toBe(false);
    expect(
      previewDistributionAlert(summary, 1, "2026-03-25", 30000),
    ).toBeNull();
  });

  it("plano atual é o sem fim de vigência", () => {
    const partner = {
      id: 1,
      name: "X",
      userId: null,
      sharePercent: 100,
      startDate: null,
      endDate: null,
      plans: [
        {
          id: 2,
          mode: "fixo",
          amount: 5000,
          referencePercent: null,
          referenceLabel: null,
          inssRate: 11,
          employerRate: 20,
          validFrom: "2027-06-01",
          validTo: null,
        },
        {
          id: 1,
          mode: "fixo",
          amount: 4000,
          referencePercent: null,
          referenceLabel: null,
          inssRate: 11,
          employerRate: 20,
          validFrom: "2027-01-01",
          validTo: "2027-05-31",
        },
      ],
    };
    expect(currentPlan(partner)?.id).toBe(2);
  });
});
