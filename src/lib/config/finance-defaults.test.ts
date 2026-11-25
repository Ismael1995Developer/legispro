import { describe, expect, it } from "vitest";
import {
  DEFAULT_FINANCIAL_CATEGORIES,
  EXPENSE_BUCKETS,
  expenseBucket,
  financeGroup,
  financialDefaultsToSeed,
} from "./finance-defaults";

describe("kit de categorias financeiras", () => {
  it("tem valores únicos e os grupos do escritório", () => {
    const values = DEFAULT_FINANCIAL_CATEGORIES.map((item) => item.value);
    expect(new Set(values).size).toBe(values.length);
    expect(financeGroup("honorarios_contratuais")).toBe("receita");
    expect(financeGroup("refeicoes")).toBe("despesa");
    expect(financeGroup("categoria_da_casa")).toBe("geral");
  });

  it("agrupa as despesas nos blocos da tela", () => {
    expect(expenseBucket("aluguel")).toBe("operacionais");
    expect(expenseBucket("custas_processuais")).toBe("juridicas");
    expect(expenseBucket("salarios")).toBe("pessoal");
    expect(expenseBucket("softwares_sistemas")).toBe("tecnologia");
    expect(expenseBucket("impostos")).toBe("tributos");
    expect(expenseBucket("categoria_da_casa")).toBe("outras");
    const despesas = DEFAULT_FINANCIAL_CATEGORIES.filter(
      (item) => item.group === "despesa",
    );
    expect(despesas).toHaveLength(18);
    for (const bucket of EXPENSE_BUCKETS) {
      expect(
        despesas.some((item) => expenseBucket(item.value) === bucket.id),
      ).toBe(true);
    }
  });

  it("só entrega o kit quando o escritório ainda não tem categoria", () => {
    expect(financialDefaultsToSeed(0)).toHaveLength(
      DEFAULT_FINANCIAL_CATEGORIES.length,
    );
    expect(financialDefaultsToSeed(3)).toEqual([]);
  });
});
