import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { calculatePeriodChange } from "@/lib/rentabilidade/calculations";

/** Card de indicador com comparação opcional vs período anterior. `positive`
 * decide se "subir" é bom (receita) ou ruim (despesas/CAC) — Épico 34: "CAC
 * menor é positivo" precisa inverter a cor em relação ao sinal da variação. */
export function KpiCard({
  label,
  value,
  sub,
  current,
  previous,
  lowerIsBetter = false,
  tone = "default",
}: {
  label: string;
  value: string;
  sub?: string;
  current?: number;
  previous?: number;
  lowerIsBetter?: boolean;
  tone?: "default" | "emerald" | "danger";
}) {
  const change =
    current !== undefined && previous !== undefined
      ? calculatePeriodChange(current, previous)
      : null;
  const improved = change !== null && (lowerIsBetter ? change < 0 : change > 0);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-xl font-bold",
          tone === "emerald" && "text-emerald-700",
          tone === "danger" && "text-danger",
          tone === "default" && "text-gray-900",
        )}
      >
        {value}
      </p>
      <div className="mt-1 flex items-center gap-2 text-xs">
        {change !== null && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-medium",
              improved ? "text-emerald-700" : "text-red-700",
            )}
            title="Comparado ao período anterior equivalente"
          >
            {change >= 0 ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            {change >= 0 ? "+" : ""}
            {change.toFixed(1)}%
          </span>
        )}
        {sub && <span className="text-gray-400">{sub}</span>}
      </div>
    </div>
  );
}
