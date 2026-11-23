"use client";

import dynamic from "next/dynamic";
import { formatMonthYearBR } from "@/lib/datas";
import { formatBRL } from "@/lib/financeiro/labels";
import type { CashFlowPoint } from "@/lib/financeiro/overview";
import { hasCashFlowMovement } from "@/lib/financeiro/overview-presentation";
import { EmptyState, SectionCard, SERIES_COLORS } from "./parts";

const SERIES = [
  { key: "Receitas", color: SERIES_COLORS.revenue },
  { key: "Despesas", color: SERIES_COLORS.expenses },
  { key: "Resultado", color: SERIES_COLORS.result },
] as const;

// Feature-046.8: só o desenho (recharts) baixa sob demanda; o cartão, a
// descrição acessível, a mensagem de vazio e a tabela seguem no HTML. Enquanto
// o desenho chega, a área fica vazia do mesmo tamanho — sem pulsar: a seção
// recarregando mantém os números esmaecidos e não pode piscar.
const CashFlowPlot = dynamic(() => import("./CashFlowPlot"), {
  ssr: false,
  loading: () => <div className="h-full w-full" aria-hidden="true" />,
});

/**
 * Fluxo de caixa: realizado (data de pagamento) mês a mês, janela que a API
 * devolve terminando no período selecionado. Dados exibidos como vieram —
 * nada é recalculado aqui.
 */
export default function CashFlowChart({ points }: { points: CashFlowPoint[] }) {
  const titleId = "fluxo-caixa-titulo";
  const first = points[0]?.month;
  const last = points[points.length - 1]?.month;
  const subtitle =
    first && last
      ? `Pela data de pagamento · ${points.length} meses, de ${formatMonthYearBR(first)} a ${formatMonthYearBR(last)}`
      : "Pela data de pagamento";
  const rows = points.map((point) => ({
    label: formatMonthYearBR(point.month),
    Receitas: point.revenue,
    Despesas: point.expenses,
    Resultado: point.result,
  }));
  const anyNegative = points.some((point) => point.result < 0);

  return (
    <SectionCard titleId={titleId} title="Fluxo de caixa" subtitle={subtitle}>
      {!hasCashFlowMovement(points) ? (
        <EmptyState>
          Não há movimentações financeiras nos meses exibidos.
        </EmptyState>
      ) : (
        <div
          className="h-72 w-full"
          role="img"
          aria-label={`Gráfico de receitas e despesas pagas por mês, com a linha do resultado, de ${formatMonthYearBR(first)} a ${formatMonthYearBR(last)}. Os valores estão na tabela "Ver dados em tabela".`}
        >
          <CashFlowPlot rows={rows} anyNegative={anyNegative} />
        </div>
      )}

      {/* Alternativa textual (sempre no HTML; recolhida por padrão). */}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-gray-600 hover:text-gray-900">
          Ver dados em tabela
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">
              Fluxo de caixa mensal: receitas, despesas e resultado
            </caption>
            <thead className="text-left text-gray-500">
              <tr>
                <th scope="col" className="py-1 pr-3 font-medium">
                  Mês
                </th>
                {SERIES.map((series) => (
                  <th
                    key={series.key}
                    scope="col"
                    className="py-1 pl-3 text-right font-medium"
                  >
                    {series.key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums text-gray-800">
              {points.map((point) => (
                <tr key={point.month}>
                  <th scope="row" className="py-1 pr-3 text-left font-normal">
                    {formatMonthYearBR(point.month)}
                  </th>
                  <td className="py-1 pl-3 text-right">
                    {formatBRL(point.revenue)}
                  </td>
                  <td className="py-1 pl-3 text-right">
                    {formatBRL(point.expenses)}
                  </td>
                  <td
                    className={`py-1 pl-3 text-right ${point.result < 0 ? "text-rose-700" : ""}`}
                  >
                    {formatBRL(point.result)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </SectionCard>
  );
}
