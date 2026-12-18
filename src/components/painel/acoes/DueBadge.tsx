import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CalendarOff,
} from "lucide-react";
import type { LegalActionDTO } from "@/lib/acoes/types";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { formatDateBR } from "@/lib/datas";
import { dueLabel, dueStatus, type DueStatus } from "./kanban-utils";

const TERMINAL: readonly string[] = TERMINAL_ACTION_STAGE_KEYS;

/* `py-[3px]`, não `py-0.5`: o globals.css pinta de cinza todo
   `.inline-flex.items-center.px-1.5.py-0.5` e a cor do prazo sumia. */
export const dueChip: Record<DueStatus, { className: string; label: string }> =
  {
    late: {
      className: "border-rose-300 bg-rose-50 text-rose-800",
      label: "Prazo vencido",
    },
    soon: {
      className: "border-amber-300 bg-amber-50 text-amber-900",
      label: "Prazo próximo",
    },
    ok: {
      className: "border-gray-200 bg-white text-gray-700",
      label: "Prazo",
    },
    none: {
      className: "border-dashed border-gray-200 bg-white text-gray-500",
      label: "Sem prazo",
    },
  };

export function DueIcon({ status }: { status: DueStatus }) {
  const className = "h-3 w-3 shrink-0";
  if (status === "late") return <AlertTriangle className={className} />;
  if (status === "soon") return <CalendarClock className={className} />;
  if (status === "none") return <CalendarOff className={className} />;
  return <CalendarDays className={className} />;
}

export function DueBadge({
  action,
  size = "md",
}: {
  action: LegalActionDTO;
  size?: "sm" | "md";
}) {
  const terminal = TERMINAL.includes(action.stage.key);
  const status = dueStatus(action.dueDate, action.isLate, { terminal });
  const chip = dueChip[status];
  const text = dueLabel(action.dueDate, status, { terminal });
  const date = action.dueDate ? formatDateBR(action.dueDate) : null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-[3px] font-semibold tabular-nums ${
        size === "sm" ? "text-[10px]" : "text-[11px]"
      } ${chip.className}`}
      title={date && date !== text ? `${chip.label}: ${date}` : chip.label}
    >
      <DueIcon status={status} />
      {text}
      <span className="sr-only"> — {chip.label}</span>
    </span>
  );
}
