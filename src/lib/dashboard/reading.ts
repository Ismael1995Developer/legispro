import { formatBRL } from "@/lib/financeiro/labels";

/** Fatos do escritório, só com os números que a tela já carregou. Sem modelo de linguagem. */
export interface OfficeReadingInput {
  prazosVencidos: number;
  lembretesVencidos: number;
  recebimentoVencido: number;
  receita?: number;
  receitaAnterior?: number;
  novosClientes?: number;
  /** Clientes do período que nasceram de um lead. Não é “contrato assinado”. */
  contratosFechados?: number;
}

function countPhrase(count: number, one: string, many: string): string {
  return count === 1 ? `Existe 1 ${one}.` : `Existem ${count} ${many}.`;
}

export function buildOfficeReading(input: OfficeReadingInput): string[] {
  const lines: string[] = [];
  if (input.prazosVencidos > 0) {
    lines.push(
      countPhrase(input.prazosVencidos, "prazo vencido", "prazos vencidos"),
    );
  }
  if (input.lembretesVencidos > 0) {
    lines.push(
      countPhrase(
        input.lembretesVencidos,
        "lembrete vencido",
        "lembretes vencidos",
      ),
    );
  }
  if (input.recebimentoVencido > 0) {
    lines.push(
      `Existem ${formatBRL(input.recebimentoVencido)} em recebimentos vencidos.`,
    );
  }
  if (
    input.receita != null &&
    input.receitaAnterior != null &&
    input.receitaAnterior > 0 &&
    input.receita < input.receitaAnterior
  ) {
    const drop =
      ((input.receitaAnterior - input.receita) / input.receitaAnterior) * 100;
    lines.push(
      `A receita do período está ${drop.toLocaleString("pt-BR", {
        maximumFractionDigits: 1,
      })}% abaixo do período anterior.`,
    );
  }
  if (
    input.novosClientes != null &&
    input.contratosFechados != null &&
    input.novosClientes > 0 &&
    input.contratosFechados === 0
  ) {
    const clientes =
      input.novosClientes === 1
        ? "Foi cadastrado 1 cliente no período"
        : `Foram cadastrados ${input.novosClientes} clientes no período`;
    lines.push(`${clientes} e nenhum veio de um lead convertido.`);
  }
  if (lines.length === 0) {
    lines.push("Nenhuma pendência crítica neste momento.");
  }
  return lines;
}
