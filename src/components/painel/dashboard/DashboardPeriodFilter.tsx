"use client";

import { Select } from "@/components/ui/Select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { DashboardPeriodInput } from "@/lib/dashboard/period";

export const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const KIND_OPTIONS: { value: "month" | "quarter" | "year"; label: string }[] = [
  { value: "month", label: "Mensal" },
  { value: "quarter", label: "Trimestral" },
  { value: "year", label: "Anual" },
];

export function periodLabel(
  input: Required<Pick<DashboardPeriodInput, "kind" | "year">> &
    DashboardPeriodInput,
): string {
  if (input.kind === "year") return `Ano ${input.year}`;
  if (input.kind === "quarter")
    return `${input.quarter}º trimestre / ${input.year}`;
  return `${MONTHS_PT[(input.month ?? 1) - 1]} / ${input.year}`;
}

export interface DashboardPeriodValue {
  kind: "month" | "quarter" | "year";
  year: number;
  month: number;
  quarter: number;
}

/** Filtro global de período do Dashboard executivo (Épico 02.2) — mensal,
 * trimestral ou anual. Afeta os blocos financeiro e comercial; a operação
 * do dia/próximos dias continua sempre relativa a "agora" (não faz sentido
 * um prazo "vencido no 3º trimestre de 2025"). */
export default function DashboardPeriodFilter({
  value,
  onChange,
  loading,
}: {
  value: DashboardPeriodValue;
  onChange: (value: DashboardPeriodValue) => void;
  loading?: boolean;
}) {
  const baseYear = new Date().getFullYear();
  const yearOptions = Array.from(
    { length: 6 },
    (_, index) => baseYear - 4 + index,
  );

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-3"
      aria-label="Filtro global de período"
    >
      {/* Hotfix de layout: mesmo SegmentedControl do PeriodFilter, em vez de
          um `flex overflow-hidden` que corta opção em tela estreita. */}
      <SegmentedControl
        ariaLabel="Tipo de período"
        className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto"
        options={KIND_OPTIONS}
        value={value.kind}
        onChange={(kind) => onChange({ ...value, kind })}
      />

      {value.kind === "month" && (
        <Select
          aria-label="Mês"
          compact
          placeholder=""
          value={String(value.month)}
          onChange={(e) =>
            onChange({ ...value, month: Number(e.target.value) })
          }
        >
          {MONTHS_PT.map((label, index) => (
            <option key={label} value={index + 1}>
              {label}
            </option>
          ))}
        </Select>
      )}
      {value.kind === "quarter" && (
        <Select
          aria-label="Trimestre"
          compact
          placeholder=""
          value={String(value.quarter)}
          onChange={(e) =>
            onChange({ ...value, quarter: Number(e.target.value) })
          }
        >
          <option value="1">1º trimestre</option>
          <option value="2">2º trimestre</option>
          <option value="3">3º trimestre</option>
          <option value="4">4º trimestre</option>
        </Select>
      )}
      <Select
        aria-label="Ano"
        compact
        placeholder=""
        value={String(value.year)}
        onChange={(e) => onChange({ ...value, year: Number(e.target.value) })}
      >
        {yearOptions.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </Select>

      <span className="ml-auto text-sm font-medium text-gray-500">
        {loading ? "Atualizando…" : periodLabel(value)}
      </span>
    </div>
  );
}
