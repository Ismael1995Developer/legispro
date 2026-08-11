import { describe, expect, it } from "vitest";
import {
  calculateAverageLTV,
  calculateAverageTicket,
  calculateCAC,
  calculateCPL,
  calculateLtvCacRatio,
  calculateMargin,
  calculatePercentReceived,
  calculatePeriodChange,
  calculateResult,
  calculateROAS,
  clientLTV,
} from "./calculations";

describe("calculateResult", () => {
  it("receita - despesas, incluindo resultado negativo", () => {
    expect(calculateResult(20_000, 5_000)).toBe(15_000);
    expect(calculateResult(1_000, 3_000)).toBe(-2_000);
  });
});

describe("calculateMargin", () => {
  it("resultado/receita em percentual", () => {
    expect(calculateMargin(20_000, 15_000)).toBeCloseTo(75, 5);
  });
  it("null sem receita — nunca 0% falso", () => {
    expect(calculateMargin(0, 0)).toBeNull();
  });
});

describe("calculateAverageTicket", () => {
  it("receita / quantidade", () => {
    expect(calculateAverageTicket(30_000, 3)).toBe(10_000);
  });
  it("null sem base", () => {
    expect(calculateAverageTicket(30_000, 0)).toBeNull();
  });
});

describe("clientLTV / calculateAverageLTV", () => {
  it("LTV de um cliente é a própria receita real acumulada", () => {
    expect(clientLTV(16_000)).toBe(16_000);
  });
  it("média só entre clientes com receita > 0", () => {
    expect(calculateAverageLTV([8_000, 0, 12_000, 0])).toBeCloseTo(10_000, 5);
  });
  it("null quando nenhum cliente tem receita", () => {
    expect(calculateAverageLTV([0, 0])).toBeNull();
    expect(calculateAverageLTV([])).toBeNull();
  });
});

describe("calculateCPL / calculateCAC", () => {
  it("CPL = investimento / leads", () => {
    expect(calculateCPL(2_000, 40)).toBe(50);
  });
  it("CAC = investimento / novos clientes", () => {
    expect(calculateCAC(2_000, 8)).toBe(250);
  });
  it("null quando denominador é zero (Épico 25)", () => {
    expect(calculateCPL(2_000, 0)).toBeNull();
    expect(calculateCAC(2_000, 0)).toBeNull();
  });
});

describe("calculateROAS — cenário obrigatório do Épico 44", () => {
  it("usa receita do escritório (20.000), NUNCA o valor bruto do acordo (50.000)", () => {
    // Acordo R$50.000 / cliente recebe R$35.000 / honorários R$15.000 /
    // sucumbência R$5.000 / receita real R$20.000 / marketing R$2.000.
    const receitaDoEscritorio = 15_000 + 5_000; // nunca 50_000
    const investimento = 2_000;
    expect(calculateROAS(receitaDoEscritorio, investimento)).toBe(10);
    expect(calculateROAS(receitaDoEscritorio, investimento)).not.toBe(
      50_000 / 2_000,
    );
  });
  it("null sem investimento", () => {
    expect(calculateROAS(20_000, 0)).toBeNull();
  });
});

describe("calculateLtvCacRatio", () => {
  it("ltv/cac", () => {
    expect(calculateLtvCacRatio(7_500, 500)).toBe(15);
  });
  it("null quando ltv ou cac indisponível", () => {
    expect(calculateLtvCacRatio(null, 500)).toBeNull();
    expect(calculateLtvCacRatio(7_500, null)).toBeNull();
    expect(calculateLtvCacRatio(7_500, 0)).toBeNull();
  });
});

describe("calculatePercentReceived", () => {
  it("recebido/previsto em percentual (honorários ou sucumbência)", () => {
    expect(calculatePercentReceived(32_000, 50_000)).toBeCloseTo(64, 5);
  });
  it("null sem previsão", () => {
    expect(calculatePercentReceived(0, 0)).toBeNull();
  });
});

describe("calculatePeriodChange", () => {
  it("variação percentual vs período anterior", () => {
    expect(calculatePeriodChange(18_500, 16_460)).toBeCloseTo(12.39, 1);
  });
  it("null quando período anterior é zero", () => {
    expect(calculatePeriodChange(100, 0)).toBeNull();
  });
});
