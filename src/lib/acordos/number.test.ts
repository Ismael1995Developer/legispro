import { describe, expect, it } from "vitest";
import { generateAgreementNumber } from "./number";

describe("generateAgreementNumber", () => {
  it("segue o formato ACD-AAMM-XXXXXX", () => {
    const number = generateAgreementNumber(
      new Date("2026-08-06T12:00:00-03:00"),
    );
    expect(number).toMatch(/^ACD-2608-[A-Z0-9]{6}$/);
  });

  it("nunca usa caracteres ambíguos (O, 0, I, 1)", () => {
    for (let i = 0; i < 200; i += 1) {
      const number = generateAgreementNumber();
      const suffix = number.split("-")[2];
      expect(suffix).not.toMatch(/[O0I1]/);
    }
  });

  it("codifica ano/mês em São Paulo", () => {
    // 2026-01-01T01:00:00Z = 2025-12-31T22:00 em São Paulo
    const number = generateAgreementNumber(new Date("2026-01-01T01:00:00Z"));
    expect(number.startsWith("ACD-2512-")).toBe(true);
  });

  it("gera valores praticamente únicos entre chamadas sucessivas", () => {
    const values = new Set(
      Array.from({ length: 500 }, () => generateAgreementNumber()),
    );
    expect(values.size).toBe(500);
  });
});
