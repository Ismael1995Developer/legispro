import { describe, expect, it } from "vitest";
import {
  countsAsExpectedRevenue,
  estimateFee,
  type FeeEstimateInput,
} from "./fee-rules";
import {
  createClientFeeSchema,
  createFeeConfigurationSchema,
} from "./fee-validation";

const base: FeeEstimateInput = {
  kind: "fixo",
  percentage: null,
  fixedAmount: null,
  recurringAmount: null,
  recurringOccurrences: null,
  hourlyRate: null,
  estimatedHours: null,
  successBase: null,
  successBaseAmount: null,
  isContingent: false,
};

describe("estimateFee", () => {
  it("percentual usa o valor da causa", () => {
    expect(
      estimateFee({ ...base, kind: "percentual", percentage: 20 }, 10000),
    ).toBe(2000);
  });

  it("hora: taxa × horas; sem horas não há estimativa", () => {
    expect(
      estimateFee(
        { ...base, kind: "hora", hourlyRate: 350, estimatedHours: 4.5 },
        null,
      ),
    ).toBe(1575);
    expect(
      estimateFee({ ...base, kind: "hora", hourlyRate: 350 }, null),
    ).toBeNull();
  });

  it("êxito nunca assume a base", () => {
    const exito = { ...base, kind: "exito", percentage: 30 };
    expect(
      estimateFee({ ...exito, successBase: "condenacao" }, 50000),
    ).toBeNull();
    expect(
      estimateFee(
        { ...exito, successBase: "condenacao", successBaseAmount: 8000 },
        50000,
      ),
    ).toBe(2400);
    expect(estimateFee({ ...exito, successBase: "causa" }, 50000)).toBe(15000);
    expect(estimateFee(exito, 50000)).toBeNull();
  });

  it("mista soma fixo e percentual; etapa usa o valor fixo", () => {
    expect(
      estimateFee(
        { ...base, kind: "mista", fixedAmount: 1000, percentage: 10 },
        20000,
      ),
    ).toBe(3000);
    expect(
      estimateFee({ ...base, kind: "etapa", fixedAmount: 1500 }, null),
    ).toBe(1500);
  });

  it("condicionado fica fora da receita prevista", () => {
    expect(countsAsExpectedRevenue({ isContingent: true })).toBe(false);
    expect(countsAsExpectedRevenue({ isContingent: false })).toBe(true);
  });
});

describe("validação por modalidade", () => {
  it("êxito exige base e, fora de 'causa', o valor da base", () => {
    expect(
      createFeeConfigurationSchema.safeParse({ kind: "exito", percentage: 30 })
        .success,
    ).toBe(false);
    expect(
      createFeeConfigurationSchema.safeParse({
        kind: "exito",
        percentage: 30,
        successBase: "acordo",
      }).success,
    ).toBe(false);
    expect(
      createFeeConfigurationSchema.safeParse({
        kind: "exito",
        percentage: 30,
        successBase: "acordo",
        successBaseAmount: 5000,
      }).success,
    ).toBe(true);
  });

  it("hora exige valor da hora; etapa exige descrição e valor", () => {
    expect(
      createFeeConfigurationSchema.safeParse({ kind: "hora" }).success,
    ).toBe(false);
    expect(
      createFeeConfigurationSchema.safeParse({ kind: "hora", hourlyRate: 300 })
        .success,
    ).toBe(true);
    expect(
      createFeeConfigurationSchema.safeParse({
        kind: "etapa",
        fixedAmount: 900,
      }).success,
    ).toBe(false);
  });

  it("independente: exige cliente, recusa tenantId no corpo e percentual sem processo", () => {
    expect(
      createClientFeeSchema.safeParse({ kind: "fixo", fixedAmount: 100 })
        .success,
    ).toBe(false);
    expect(
      createClientFeeSchema.safeParse({
        kind: "fixo",
        fixedAmount: 100,
        clientId: 1,
        tenantId: "x",
      }).success,
    ).toBe(false);
    expect(
      createClientFeeSchema.safeParse({
        kind: "percentual",
        percentage: 10,
        clientId: 1,
      }).success,
    ).toBe(false);
    expect(
      createClientFeeSchema.safeParse({
        kind: "fixo",
        fixedAmount: 100,
        clientId: 1,
      }).success,
    ).toBe(true);
  });
});
