import { describe, expect, it } from "vitest";
import { parseMoneyInput, parsePastedAmount, sumMoney } from "./money";

describe("parseMoneyInput", () => {
  it("aceita formato simples (ponto decimal ou inteiro)", () => {
    expect(parseMoneyInput("1500")).toBe(1500);
    expect(parseMoneyInput("1500.50")).toBe(1500.5);
  });

  it("aceita formato BR (ponto de milhar, vírgula decimal)", () => {
    expect(parseMoneyInput("1.500,50")).toBe(1500.5);
    expect(parseMoneyInput("1500,50")).toBe(1500.5);
  });

  it("ponto de milhar sem vírgula não vira centavo (Feature-031.4)", () => {
    expect(parseMoneyInput("1.500")).toBe(1500);
    expect(parseMoneyInput("12.345.678")).toBe(12_345_678);
    expect(parseMoneyInput("  2.000  ")).toBe(2000);
  });

  it("ponto com 1 ou 2 casas continua decimal", () => {
    expect(parseMoneyInput("1.5")).toBe(1.5);
    expect(parseMoneyInput("1500.5")).toBe(1500.5);
    expect(parseMoneyInput("0.99")).toBe(0.99);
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

describe("sumMoney", () => {
  it("soma em centavos inteiros: 0,10 + 0,20 = 0,30", () => {
    expect(sumMoney([0.1, 0.2], (v) => v)).toBe(0.3);
  });

  it("arredonda cada parcela ao centavo antes de somar", () => {
    // Duas participações de 1/3 de R$ 10,00 (3,333…): 3,33 + 3,33 = 6,66.
    expect(sumMoney([10 / 3, 10 / 3], (v) => v)).toBe(6.66);
  });

  it("lista vazia soma zero", () => {
    expect(sumMoney([], (v: number) => v)).toBe(0);
  });
});
