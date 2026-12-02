"use client";

import {
  AlertTriangle,
  CalendarClock,
  CalendarRange,
  ListTodo,
  type LucideIcon,
} from "lucide-react";
import {
  ACTION_DUE_FILTERS,
  ACTION_DUE_FILTER_LABELS,
  type ActionBoardSummary,
  type ActionDueFilter,
} from "@/lib/acoes/board";

const LOOK: Record<
  ActionDueFilter,
  { icon: LucideIcon; tone: string; hot: string }
> = {
  open: { icon: ListTodo, tone: "bg-primary/10 text-primary", hot: "" },
  late: {
    icon: AlertTriangle,
    tone: "bg-rose-50 text-rose-700",
    hot: "text-rose-700",
  },
  today: {
    icon: CalendarClock,
    tone: "bg-amber-50 text-amber-800",
    hot: "text-amber-800",
  },
  week: { icon: CalendarRange, tone: "bg-sky-50 text-sky-800", hot: "" },
};

/**
 * Indicadores do topo. Contam só o que a pessoa pode ver (o servidor aplica
 * o escopo) e respeitam os outros filtros. Clicar filtra; clicar de novo
 * tira o filtro.
 */
export default function ActionIndicators({
  summary,
  active,
  onSelect,
}: {
  summary: ActionBoardSummary | undefined;
  active: ActionDueFilter | null;
  onSelect: (due: ActionDueFilter | null) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Indicadores de prazo — clique para filtrar"
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 sm:pb-0"
    >
      {ACTION_DUE_FILTERS.map((key) => {
        const { icon: Icon, tone, hot } = LOOK[key];
        const value = summary?.[key];
        const pressed = active === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={pressed}
            onClick={() => onSelect(pressed ? null : key)}
            className={`flex min-w-[9.5rem] shrink-0 items-center gap-2.5 rounded-xl border bg-white px-3 py-2 text-left shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-dark focus-visible:ring-offset-1 sm:min-w-0 ${
              pressed
                ? "border-primary bg-primary/[0.04] ring-1 ring-primary"
                : "border-gray-200 hover:border-primary/40"
            }`}
          >
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}
              aria-hidden
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <strong
                className={`block text-lg font-bold leading-tight tabular-nums ${
                  value && hot ? hot : "text-gray-900"
                }`}
              >
                {value ?? "—"}
              </strong>
              <span className="block truncate text-xs text-gray-600">
                {ACTION_DUE_FILTER_LABELS[key]}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
