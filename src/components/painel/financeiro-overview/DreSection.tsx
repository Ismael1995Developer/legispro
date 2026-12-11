import Link from "next/link";
import { formatDateBR } from "@/lib/datas";
import type { FinanceDre, DreLine } from "@/lib/financeiro/dre";
import { formatBRL } from "@/lib/financeiro/labels";
import { dreLineHref } from "@/lib/financeiro/page-state";

export const DRE_HINT =
  "Gerencial, não contábil: regime de caixa (data do pagamento). Impostos entram pelo valor pago no período; estimativa e apuração ficam no planejamento tributário.";

const SIGN: Record<DreLine["role"], string> = {
  add: "(+)",
  subtract: "(−)",
  subtotal: "(=)",
};

function Amount({ value, role }: { value: number; role: DreLine["role"] }) {
  const negative = role === "subtotal" && value < 0;
  return (
    <span className={negative ? "text-rose-700" : undefined}>
      {formatBRL(value)}
    </span>
  );
}

/** DRE gerencial do período, aberta sob demanda. Cada linha com origem leva
 * aos lançamentos que a compõem (mesmo período, mesma natureza). */
export default function DreSection({
  dre,
  period,
}: {
  dre: FinanceDre;
  period: { from: string; to: string };
}) {
  const hasPrevious = dre.lines.some((line) => line.previous !== null);
  const profit = dre.lines.find((line) => line.key === "lucro_gerencial");
  const cell = "px-3 py-2 text-right tabular-nums";
  return (
    <details className="group rounded-xl border border-gray-200 bg-white">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-sm font-semibold text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden">
        <span>DRE gerencial</span>
        <span className="flex flex-wrap items-center gap-3 text-xs font-normal text-gray-600">
          {profit && (
            <span>
              Lucro gerencial{" "}
              <strong className="font-semibold text-gray-900">
                {formatBRL(profit.amount)}
              </strong>
              {dre.margin !== null && <> · margem {dre.margin}%</>}
            </span>
          )}
          <span className="group-open:hidden">Mostrar DRE</span>
          <span className="hidden group-open:inline">Ocultar</span>
        </span>
      </summary>

      <div className="space-y-4 border-t border-gray-100 p-4 text-sm">
        <p className="text-xs text-gray-600">{DRE_HINT}</p>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <caption className="sr-only">
              DRE gerencial de {formatDateBR(period.from)} a{" "}
              {formatDateBR(period.to)}
            </caption>
            <thead className="text-xs text-gray-600">
              <tr className="border-b border-gray-100">
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  Linha
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Período
                </th>
                {hasPrevious && (
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Período anterior
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {dre.lines.map((line) => {
                const subtotal = line.role === "subtotal";
                const label = `${SIGN[line.role]} ${line.label}`;
                return (
                  <tr
                    key={line.key}
                    className={
                      subtotal ? "bg-gray-50 font-semibold" : undefined
                    }
                  >
                    <th
                      scope="row"
                      className="px-3 py-2 text-left font-[inherit] text-gray-800"
                    >
                      {line.drill && line.amount !== 0 ? (
                        <Link
                          href={dreLineHref({ ...line.drill, ...period })}
                          className="inline-flex min-h-11 items-center underline decoration-gray-300 underline-offset-2 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          aria-label={`${label}: ver lançamentos de origem`}
                        >
                          {label}
                        </Link>
                      ) : (
                        label
                      )}
                    </th>
                    <td className={cell}>
                      <Amount value={line.amount} role={line.role} />
                    </td>
                    {hasPrevious && (
                      <td className={`${cell} text-gray-600`}>
                        {line.previous === null ? (
                          "—"
                        ) : (
                          <Amount value={line.previous} role={line.role} />
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {dre.outsideResult.length > 0 && (
          <div>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-600">
              Fora do resultado (só caixa)
            </h3>
            <ul className="divide-y divide-gray-100">
              {dre.outsideResult.map((item) => (
                <li
                  key={`${item.direction}-${item.nature}`}
                  className="flex items-center justify-between gap-3"
                >
                  <Link
                    href={dreLineHref({ ...item.drill, ...period })}
                    className="inline-flex min-h-11 items-center text-gray-700 underline decoration-gray-300 underline-offset-2 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    {item.direction === "entrada" ? "Entrada" : "Saída"}:{" "}
                    {item.label}
                  </Link>
                  <span className="tabular-nums">
                    {item.direction === "entrada" ? "+" : "−"}{" "}
                    {formatBRL(item.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <dl className="grid gap-x-4 gap-y-1 text-xs text-gray-600 sm:grid-cols-[1fr_auto]">
          <dt>
            Resultado de caixa do período (lucro + entradas − saídas fora do
            resultado)
          </dt>
          <dd className="text-right tabular-nums font-medium text-gray-900">
            {formatBRL(dre.cashResult)}
          </dd>
          <dt>
            Acumulado do ano ({formatDateBR(dre.yearToDate.from)} a{" "}
            {formatDateBR(dre.yearToDate.to)}): receita própria
          </dt>
          <dd className="text-right tabular-nums">
            {formatBRL(dre.yearToDate.ownRevenue)}
          </dd>
          <dt>Acumulado do ano: lucro gerencial</dt>
          <dd className="text-right tabular-nums">
            {formatBRL(dre.yearToDate.managementProfit)}
          </dd>
        </dl>
      </div>
    </details>
  );
}
