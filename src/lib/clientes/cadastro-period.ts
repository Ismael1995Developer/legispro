import { dateKeyInSaoPaulo } from "@/lib/dashboard/date";
import { periodRange } from "@/lib/financeiro/period-filter";

/** Atalhos do filtro de cadastro na lista de clientes. */
export const CADASTRO_PERIODS = [
  "all",
  "month",
  "quarter",
  "year",
  "custom",
] as const;

export type CadastroPeriod = (typeof CADASTRO_PERIODS)[number];

export const CADASTRO_PERIOD_LABELS: Record<CadastroPeriod, string> = {
  all: "Todo o período",
  month: "Este mês",
  quarter: "Este trimestre",
  year: "Este ano",
  custom: "Data personalizada",
};

/** Intervalo inclusivo (YYYY-MM-DD) do atalho, no calendário de São Paulo. */
export function cadastroPresetRange(
  kind: Exclude<CadastroPeriod, "all" | "custom">,
  now = new Date(),
): { from: string; to: string } {
  const [year, month] = dateKeyInSaoPaulo(now).split("-").map(Number);
  return periodRange({
    kind,
    year,
    month,
    quarter: Math.floor((month - 1) / 3) + 1,
    from: "",
    to: "",
  });
}

/** Reconhece um par de datas vindo da URL como um atalho, senão personalizado. */
export function cadastroPeriodFromRange(
  from: string,
  to: string,
  now = new Date(),
): CadastroPeriod {
  if (!from && !to) return "all";
  for (const kind of ["month", "quarter", "year"] as const) {
    const range = cadastroPresetRange(kind, now);
    if (range.from === from && range.to === to) return kind;
  }
  return "custom";
}
