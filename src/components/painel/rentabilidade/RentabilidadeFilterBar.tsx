"use client";

import { useEffect, useState } from "react";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/utils";
import { AREA_LABELS } from "@/lib/processos/labels";
import { PROCESS_AREAS } from "@/lib/processos/types";
import {
  MARKETING_CHANNELS,
  MARKETING_CHANNEL_LABELS,
} from "@/lib/marketing/channels";

const MONTHS_PT = [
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

export interface RentabilidadeFilterState {
  kind: "month" | "quarter" | "year" | "custom";
  year: number;
  month: number;
  quarter: number;
  from: string;
  to: string;
  responsibleId: string;
  area: string;
  channel: string;
}

export function defaultRentabilidadeFilters(): RentabilidadeFilterState {
  const now = new Date();
  return {
    kind: "month",
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    quarter: Math.floor(now.getMonth() / 3) + 1,
    from: "",
    to: "",
    responsibleId: "",
    area: "",
    channel: "",
  };
}

export function rentabilidadeFiltersToQuery(
  filters: RentabilidadeFilterState,
): URLSearchParams {
  const params = new URLSearchParams({ kind: filters.kind });
  if (filters.kind === "custom") {
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
  } else {
    params.set("year", String(filters.year));
    if (filters.kind === "month") params.set("month", String(filters.month));
    if (filters.kind === "quarter")
      params.set("quarter", String(filters.quarter));
  }
  if (filters.responsibleId) params.set("responsibleId", filters.responsibleId);
  if (filters.area) params.set("area", filters.area);
  if (filters.channel) params.set("channel", filters.channel);
  return params;
}

const KIND_OPTIONS: {
  value: RentabilidadeFilterState["kind"];
  label: string;
}[] = [
  { value: "month", label: "Mensal" },
  { value: "quarter", label: "Trimestral" },
  { value: "year", label: "Anual" },
  { value: "custom", label: "Personalizado" },
];

export default function RentabilidadeFilterBar({
  value,
  onChange,
  loading,
}: {
  value: RentabilidadeFilterState;
  onChange: (value: RentabilidadeFilterState) => void;
  loading?: boolean;
}) {
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const baseYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 6 }, (_, i) => baseYear - 4 + i);

  useEffect(() => {
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsers(d?.users ?? []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-gray-200">
          {KIND_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange({ ...value, kind: option.value })}
              className={cn(
                "px-3 py-1.5 text-sm font-medium transition-colors",
                value.kind === option.value
                  ? "bg-brand-primary text-white"
                  : "bg-white text-gray-600 hover:bg-gray-50",
              )}
              aria-pressed={value.kind === option.value}
            >
              {option.label}
            </button>
          ))}
        </div>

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
            {MONTHS_PT.map((label, i) => (
              <option key={label} value={i + 1}>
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
        {value.kind !== "custom" && (
          <Select
            aria-label="Ano"
            compact
            placeholder=""
            value={String(value.year)}
            onChange={(e) =>
              onChange({ ...value, year: Number(e.target.value) })
            }
          >
            {yearOptions.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </Select>
        )}
        {value.kind === "custom" && (
          <>
            <input
              type="date"
              aria-label="Data inicial"
              value={value.from}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
              className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm"
            />
            <span className="text-sm text-gray-400">→</span>
            <input
              type="date"
              aria-label="Data final"
              value={value.to}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
              className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm"
            />
          </>
        )}

        {loading && (
          <span className="ml-auto text-xs text-gray-400">Atualizando…</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
        <Select
          aria-label="Responsável"
          compact
          placeholder="Todos os responsáveis"
          value={value.responsibleId}
          onChange={(e) =>
            onChange({ ...value, responsibleId: e.target.value })
          }
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Área jurídica"
          compact
          placeholder="Todas as áreas"
          value={value.area}
          onChange={(e) => onChange({ ...value, area: e.target.value })}
        >
          {PROCESS_AREAS.map((a) => (
            <option key={a} value={a}>
              {AREA_LABELS[a]}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Canal de aquisição"
          compact
          placeholder="Todos os canais"
          value={value.channel}
          onChange={(e) => onChange({ ...value, channel: e.target.value })}
        >
          {MARKETING_CHANNELS.map((c) => (
            <option key={c} value={c}>
              {MARKETING_CHANNEL_LABELS[c]}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
