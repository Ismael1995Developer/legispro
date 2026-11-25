"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { AreaSlice } from "@/lib/dashboard/areas";

const COLORS = [
  "#0F2A5A",
  "#2563EB",
  "#059669",
  "#D97706",
  "#7C3AED",
  "#0F766E",
  "#64748B",
  "#C9A227",
];

export default function AreaChart({ data }: { data: AreaSlice[] }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  return (
    <section className="dash-card rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">
        Processos em andamento por área
      </h2>
      <p className="mt-1 text-xs text-gray-500">
        Carteira ativa agora, sem recorte do período.
      </p>
      {total === 0 ? (
        <p className="py-10 text-center text-sm text-gray-400">
          Nenhum processo em andamento.
        </p>
      ) : (
        <div className="mt-2 grid items-center gap-4 md:grid-cols-[16rem_1fr]">
          <div
            className="h-56"
            role="img"
            aria-label="Gráfico de processos em andamento por área jurídica"
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.map((item) => ({
                    label: item.label,
                    count: item.count,
                    area: item.area,
                  }))}
                  dataKey="count"
                  nameKey="label"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={2}
                  isAnimationActive
                >
                  {data.map((item, index) => (
                    <Cell
                      key={item.area}
                      fill={COLORS[index % COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="space-y-2">
            {data.map((item, index) => (
              <li key={item.area} className="flex items-center gap-2 text-sm">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COLORS[index % COLORS.length] }}
                />
                <span className="text-gray-700">{item.label}</span>
                <span className="ml-auto font-medium text-gray-900">
                  {item.count}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
