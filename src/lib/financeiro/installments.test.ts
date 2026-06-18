import { describe, it, expect } from "vitest";
import { generateInstallments, addMonths } from "./installments";

describe("generateInstallments", () => {
  it("count=1 gera uma parcela com o valor total", () => {
    const r = generateInstallments({
      total: 1500,
      count: 1,
      firstDueDate: new Date(2026, 0, 10),
    });
    expect(r).toHaveLength(1);
    expect(r[0].amount).toBe(1500);
    expect(r[0].number).toBe(1);
  });

  it("divide e ajusta os centavos na última parcela (soma exata)", () => {
    const r = generateInstallments({
      total: 1000,
      count: 3,
      firstDueDate: new Date(2026, 0, 10),
    });
    expect(r[0].amount).toBeCloseTo(333.33, 2);
    expect(r[1].amount).toBeCloseTo(333.33, 2);
    expect(r[2].amount).toBeCloseTo(333.34, 2);
    const somaCents = r.reduce((s, p) => s + Math.round(p.amount * 100), 0);
    expect(somaCents).toBe(100000); // R$ 1.000,00
  });

  it("gera N parcelas numeradas com vencimentos mensais", () => {
    const r = generateInstallments({
      total: 1200,
      count: 12,
      firstDueDate: new Date(2026, 0, 15),
    });
    expect(r).toHaveLength(12);
    expect(r[0].number).toBe(1);
    expect(r[11].number).toBe(12);
    expect(r[0].dueDate.getMonth()).toBe(0); // janeiro
    expect(r[1].dueDate.getMonth()).toBe(1); // fevereiro
    expect(r[11].dueDate.getMonth()).toBe(11); // dezembro
  });
});

describe("addMonths", () => {
  it("ajusta para o último dia do mês quando o dia não existe", () => {
    const r = addMonths(new Date(2026, 0, 31), 1); // 31/jan + 1 mês
    expect(r.getMonth()).toBe(1); // fevereiro
    expect(r.getDate()).toBe(28); // 2026 não é bissexto
  });
});
