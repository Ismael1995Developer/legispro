"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBRL } from "@/lib/financeiro/labels";
import { SERIES_COLORS, Swatch } from "./parts";

/**
 * Só o DESENHO do fluxo de caixa (recharts). Feature-046.8: carregado sob
 * demanda pelo `CashFlowChart`, que continua entregando no HTML o cartão, a
 * descrição acessível, a mensagem de vazio e a tabela alternativa.
 */
export interface CashFlowRow {
  label: string;
  Receitas: number;
  Despesas: number;
  Resultado: number;
}

const compactBRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Tooltip: valor completo em R$; texto em cor de texto, a cor da série só no
 * quadradinho ao lado (dataviz: texto nunca veste a cor da série). */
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
      <p className="mb-1 font-semibold text-gray-900">{label}</p>
      {payload.map((item) => (
        <p key={item.name} className="flex items-center gap-2 text-gray-700">
          <Swatch color={item.color} />
          {item.name}:{" "}
          <span className="text-gray-900">{formatBRL(item.value)}</span>
        </p>
      ))}
    </div>
  );
}

export default function CashFlowPlot({
  rows,
  anyNegative,
}: {
  rows: CashFlowRow[];
  anyNegative: boolean;
}) {
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      initialDimension={{ width: 640, height: 288 }}
    >
      <ComposedChart data={rows} barGap={2} margin={{ left: 0, right: 8 }}>
        <CartesianGrid vertical={false} stroke="#e5e7eb" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: "#4b5563" }}
          axisLine={{ stroke: "#e5e7eb" }}
          tickLine={false}
          interval="preserveStartEnd"
          minTickGap={8}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#4b5563" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(value: number) => compactBRL.format(value)}
          width={64}
        />
        {anyNegative && <ReferenceLine y={0} stroke="#9ca3af" />}
        <Tooltip content={<TooltipContent />} cursor={{ fill: "#f3f4f6" }} />
        <Legend
          wrapperStyle={{ fontSize: 12 }}
          iconType="square"
          // Texto da legenda em cor de texto (a cor da série fica só no
          // ícone): verde sobre branco não atinge 4,5:1.
          formatter={(value: string) => (
            <span style={{ color: "#374151" }}>{value}</span>
          )}
        />
        <Bar
          dataKey="Receitas"
          fill={SERIES_COLORS.revenue}
          radius={[4, 4, 0, 0]}
          maxBarSize={20}
        />
        <Bar
          dataKey="Despesas"
          fill={SERIES_COLORS.expenses}
          radius={[4, 4, 0, 0]}
          maxBarSize={20}
        />
        <Line
          type="monotone"
          dataKey="Resultado"
          stroke={SERIES_COLORS.result}
          strokeWidth={2}
          dot={{
            r: 4,
            fill: SERIES_COLORS.result,
            stroke: "#ffffff",
            strokeWidth: 2,
          }}
          activeDot={{ r: 5 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
