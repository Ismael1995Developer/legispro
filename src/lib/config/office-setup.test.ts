import { describe, expect, it } from "vitest";
import {
  OFFICE_AREA_CHOICES,
  OFFICE_PAYMENT_CHOICES,
  OfficeSetupError,
  officeSetupPending,
  parseOfficeSetupAnswers,
} from "./office-setup";

describe("configuração inicial do escritório", () => {
  it("pergunta enquanto não há área e a resposta ainda não foi salva", () => {
    expect(officeSetupPending(null, 0)).toBe(true);
    expect(officeSetupPending("1", 0)).toBe(false);
    expect(officeSetupPending(null, 2)).toBe(false);
  });

  it("aceita só áreas e formas conhecidas, com ao menos uma de cada", () => {
    expect(
      parseOfficeSetupAnswers({
        areas: ["civil", "civil", "inventada", "familia"],
        payments: ["pix", "boleto", "vale"],
      }),
    ).toEqual({
      areas: ["civil", "familia"],
      payments: ["pix", "boleto"],
    });
    expect(OFFICE_AREA_CHOICES.map((item) => item.value)).toContain("civil");
    expect(OFFICE_PAYMENT_CHOICES).toHaveLength(6);
  });

  it("recusa lista vazia", () => {
    expect(() =>
      parseOfficeSetupAnswers({ areas: [], payments: ["pix"] }),
    ).toThrow(OfficeSetupError);
    expect(() =>
      parseOfficeSetupAnswers({ areas: ["civil"], payments: [] }),
    ).toThrow(OfficeSetupError);
  });
});
