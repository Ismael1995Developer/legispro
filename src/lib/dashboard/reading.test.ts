import { describe, expect, it } from "vitest";
import { formatBRL } from "@/lib/financeiro/labels";
import { buildOfficeReading } from "./reading";

describe("leitura do escritório", () => {
  it("lista só o que está pendente", () => {
    expect(
      buildOfficeReading({
        prazosVencidos: 2,
        lembretesVencidos: 15,
        recebimentoVencido: 1080,
        receita: 100,
        receitaAnterior: 200,
        novosClientes: 42,
        contratosFechados: 0,
      }),
    ).toEqual([
      "Existem 2 prazos vencidos.",
      "Existem 15 lembretes vencidos.",
      `Existem ${formatBRL(1080)} em recebimentos vencidos.`,
      "A receita do período está 50% abaixo do período anterior.",
      "Foram cadastrados 42 clientes no período e nenhum veio de um lead convertido.",
    ]);
  });

  it("não inventa queda nem conversão quando falta base", () => {
    expect(
      buildOfficeReading({
        prazosVencidos: 0,
        lembretesVencidos: 0,
        recebimentoVencido: 0,
        receita: 10,
        receitaAnterior: 0,
        novosClientes: 3,
        contratosFechados: 1,
      }),
    ).toEqual(["Nenhuma pendência crítica neste momento."]);
  });
});
