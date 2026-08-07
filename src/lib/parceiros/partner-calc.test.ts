import { describe, expect, it } from "vitest";
import {
  computePartnerShare,
  validatePartnerPercentages,
} from "./partner-calc";

describe("computePartnerShare", () => {
  it("calcula percentual sobre honorários contratuais", () => {
    const share = computePartnerShare(
      {
        participationType: "percentual_contratual",
        percentage: 30,
        fixedAmount: null,
      },
      10000,
      2000,
    );
    expect(share).toBe(3000);
  });

  it("calcula percentual sobre sucumbência", () => {
    const share = computePartnerShare(
      {
        participationType: "percentual_sucumbencia",
        percentage: 50,
        fixedAmount: null,
      },
      10000,
      2000,
    );
    expect(share).toBe(1000);
  });

  it("calcula percentual sobre ambas as bases somadas", () => {
    const share = computePartnerShare(
      {
        participationType: "percentual_ambos",
        percentage: 10,
        fixedAmount: null,
      },
      10000,
      2000,
    );
    expect(share).toBe(1200);
  });

  it("valor fixo ignora as bases", () => {
    const share = computePartnerShare(
      { participationType: "fixo", percentage: null, fixedAmount: 1500 },
      10000,
      2000,
    );
    expect(share).toBe(1500);
  });
});

describe("validatePartnerPercentages", () => {
  it("aceita quando a soma por base não ultrapassa 100%", () => {
    const error = validatePartnerPercentages([
      { participationType: "percentual_contratual", percentage: 40 },
      { participationType: "percentual_contratual", percentage: 60 },
    ]);
    expect(error).toBeNull();
  });

  it("rejeita quando a soma sobre honorários contratuais ultrapassa 100%", () => {
    const error = validatePartnerPercentages([
      { participationType: "percentual_contratual", percentage: 60 },
      { participationType: "percentual_contratual", percentage: 60 },
    ]);
    expect(error).toMatch(/honorários contratuais/);
  });

  it("percentual_ambos conta para as duas bases", () => {
    const error = validatePartnerPercentages([
      { participationType: "percentual_ambos", percentage: 60 },
      { participationType: "percentual_sucumbencia", percentage: 60 },
    ]);
    expect(error).toMatch(/sucumbência/);
  });

  it("valor fixo não entra na soma de percentuais", () => {
    const error = validatePartnerPercentages([
      { participationType: "fixo", percentage: null },
      { participationType: "percentual_contratual", percentage: 100 },
    ]);
    expect(error).toBeNull();
  });
});
