import { describe, expect, it } from "vitest";
import { parseMoneyInput, parsePastedAmount } from "./money";

describe("parseMoneyInput", () => {
  it("aceita formato simples (ponto decimal ou inteiro)", () => {
    expect(parseMoneyInput("1500")).toBe(1500);
    expect(parseMoneyInput("1500.50")).toBe(1500.5);
  });

  it("aceita formato BR (ponto de milhar, vírgula decimal)", () => {
    expect(parseMoneyInput("1.500,50")).toBe(1500.5);
    expect(parseMoneyInput("1500,50")).toBe(1500.5);
  });
});

describe("parsePastedAmount", () => {
  it("normaliza os formatos colados no campo Valor da causa", () => {
    expect(parsePastedAmount("1500")).toBe(1500);
    expect(parsePastedAmount("1500,50")).toBe(1500.5);
    expect(parsePastedAmount("1.500,50")).toBe(1500.5);
    expect(parsePastedAmount("R$ 1.500,50")).toBe(1500.5);
  });

  it("ignora símbolos e espaços ao redor do valor", () => {
    expect(parsePastedAmount("  R$ 1.500,50  ")).toBe(1500.5);
  });

  it("retorna NaN quando não há dígito colado", () => {
    expect(Number.isNaN(parsePastedAmount("R$ "))).toBe(true);
    expect(Number.isNaN(parsePastedAmount(""))).toBe(true);
  });
});
