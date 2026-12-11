"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBRL } from "@/lib/financeiro/labels";
import type { RevenueSeriesPoint } from "@/lib/rentabilidade/types";
import { formatMonthYearBR } from "@/lib/datas";

// Mesma paleta validada de RevenueChart (ver skill dataviz) + violeta para
// sucumbência, consistente com o resumo financeiro do Acordo.
const HONORARIOS_COLOR = "#2563eb"; // blue-600
const SUCUMBENCIA_COLOR = "#7c3aed"; // violet-600

const compactBRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

function TooltipContent({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number; name: string; color: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3 text-sm shadow-md">
      <p className="mb-1 font-medium text-gray-900">{label}</p>
      {payload.map((item) => (
        <p key={item.name} style={{ color: item.color }}>
          {item.name}: {formatBRL(item.value)}
        </p>
      ))}
    </div>
  );
}

export default function RevenueSeriesChart({
  data,
}: {
  data: RevenueSeriesPoint[];
}) {
  const chartData = data.map((p) => ({
    // Eixo mensal no padrão brasileiro MM/AAAA (ex.: 09/2026).
    label: formatMonthYearBR({ year: p.year, month: p.month }),
    Honorários: p.honorarios,
    Sucumbência: p.sucumbencia,
  }));
  const hasData = data.some((p) => p.receita > 0);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-900">
        Receita ao longo do tempo
      </h3>
      {!hasData ? (
        <p className="py-10 text-center text-sm text-gray-400">
          Sem receita paga neste período.
        </p>
      ) : (
        <div
          className="h-64 w-full"
          role="img"
          aria-label={`Gráfico de barras empilhadas de honorários e sucumbência por mês. Os valores estão na tabela "Ver dados em tabela".`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barGap={2}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e5e7eb"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "#6b7280" }}
                axisLine={{ stroke: "#e5e7eb" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#6b7280" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: number) => compactBRL.format(value)}
                width={56}
              />
              <Tooltip
                content={<TooltipContent />}
                cursor={{ fill: "#f3f4f6" }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                dataKey="Honorários"
                stackId="receita"
                fill={HONORARIOS_COLOR}
                radius={[0, 0, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="Sucumbência"
                stackId="receita"
                fill={SUCUMBENCIA_COLOR}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {hasData && (
        <details className="mt-3 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-xs text-gray-600 hover:text-gray-900">
            Ver dados em tabela
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs">
              <caption className="sr-only">
                Receita paga por mês: honorários, sucumbência e total
              </caption>
              <thead className="text-left text-gray-500">
                <tr>
                  <th scope="col" className="py-1 pr-3 font-medium">
                    Mês
                  </th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">
                    Honorários
                  </th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">
                    Sucumbência
                  </th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 tabular-nums text-gray-800">
                {data.map((p) => (
                  <tr key={`${p.year}-${p.month}`}>
                    <th scope="row" className="py-1 pr-3 text-left font-normal">
                      {formatMonthYearBR({ year: p.year, month: p.month })}
                    </th>
                    <td className="py-1 pl-3 text-right">
                      {formatBRL(p.honorarios)}
                    </td>
                    <td className="py-1 pl-3 text-right">
                      {formatBRL(p.sucumbencia)}
                    </td>
                    <td className="py-1 pl-3 text-right">
                      {formatBRL(p.receita)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
