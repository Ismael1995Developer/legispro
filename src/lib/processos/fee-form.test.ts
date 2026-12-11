import { describe, expect, it } from "vitest";
import { emptyFeeExtra, extraFeePayload, isExtraKind } from "./fee-form";

describe("extraFeePayload", () => {
  it("envia só os campos da modalidade; vazio vira ausente", () => {
    const state = {
      ...emptyFeeExtra(),
      hourlyRate: 300,
      stageLabel: "Recurso",
    };
    expect(extraFeePayload("hora", state)).toEqual({
      isContingent: false,
      hourlyRate: 300,
      estimatedHours: undefined,
    });
  });

  it("êxito só envia o valor da base fora de 'valor da causa'", () => {
    const causa = extraFeePayload("exito", {
      ...emptyFeeExtra(),
      successBase: "causa",
      successBaseAmount: 900,
    });
    expect(causa).not.toHaveProperty("successBaseAmount");
    const acordo = extraFeePayload("exito", {
      ...emptyFeeExtra(),
      successBase: "acordo",
      successBaseAmount: 900,
    });
    expect(acordo).toMatchObject({
      percentage: "30",
      successBase: "acordo",
      successBaseAmount: 900,
    });
  });

  it("isExtraKind separa as modalidades novas", () => {
    expect(isExtraKind("mista")).toBe(true);
    expect(isExtraKind("fixo")).toBe(false);
  });
});
