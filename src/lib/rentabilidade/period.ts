/**
 * Período da Rentabilidade — mês/trimestre/ano reaproveitam
 * `resolveDashboardPeriod` (mesmo cálculo, mesmo fuso, mesmo período
 * anterior para comparação). "Personalizado" (Épico 03: "01/01/2026 →
 * 31/08/2026") é um conceito que o Dashboard executivo não tem — por isso
 * um tipo próprio aqui, em vez de forçar um 4º `kind` dentro de
 * `DashboardPeriodRange` (evita mexer em código compartilhado com o
 * Dashboard só por causa disso).
 */

import {
  resolveDashboardPeriod,
  type DashboardPeriodInput,
} from "@/lib/dashboard/period";
import { startOfSaoPauloDate } from "@/lib/dashboard/date";

export type RentabilidadePeriodKind = "month" | "quarter" | "year" | "custom";

export interface RentabilidadePeriodRange {
  kind: RentabilidadePeriodKind;
  year: number;
  month?: number;
  quarter?: number;
  start: Date;
  end: Date;
  previousStart: Date;
  previousEnd: Date;
}

export interface RentabilidadePeriodInput extends DashboardPeriodInput {
  from?: string; // YYYY-MM-DD — só quando kind === "custom"
  to?: string; // YYYY-MM-DD, inclusivo
}

export function resolveRentabilidadePeriod(
  input: RentabilidadePeriodInput,
  now = new Date(),
): RentabilidadePeriodRange {
  if (input.kind === "custom" && input.from && input.to) {
    const start = startOfSaoPauloDate(input.from);
    const end = new Date(startOfSaoPauloDate(input.to).getTime() + 86_400_000); // "to" é inclusivo
    const spanMs = Math.max(end.getTime() - start.getTime(), 86_400_000);
    return {
      kind: "custom",
      year: start.getFullYear(),
      start,
      end,
      previousStart: new Date(start.getTime() - spanMs),
      previousEnd: start,
    };
  }
  const resolved = resolveDashboardPeriod(input, now);
  return { ...resolved };
}

/** Meses cobertos por um período, para série mensal de gráfico — genérico
 * (funciona para "custom" também, ao contrário de `monthsInPeriod` do
 * Dashboard, que assume só mês/trimestre/ano). Limitado a 24 meses (não
 * deixa um período personalizado gigante gerar uma série absurda).
 *
 * `range.end` é EXCLUSIVO ([start, end)) em todo o módulo — por isso o mês
 * final usa `end - 1 dia`, não `end` puro (senão entra 1 mês extra vazio,
 * já que o início do mês seguinte sempre é o `end`).
 *
 * Para "month" (visão mensal), mostra os 6 meses terminando no selecionado
 * — mesmo critério do Dashboard executivo (`monthsInPeriod`), para dar
 * contexto de tendência em vez de uma única barra. */
export function monthsInRentabilidadePeriod(
  range: RentabilidadePeriodRange,
): { year: number; month: number }[] {
  const months: { year: number; month: number }[] = [];

  let year: number;
  let month: number;
  if (range.kind === "month") {
    year = range.year;
    month = (range.month ?? range.start.getUTCMonth() + 1) - 5;
    while (month < 1) {
      month += 12;
      year -= 1;
    }
  } else {
    year = range.start.getUTCFullYear();
    month = range.start.getUTCMonth() + 1;
  }

  const lastIncludedDay = new Date(range.end.getTime() - 86_400_000);
  const endYear = lastIncludedDay.getUTCFullYear();
  const endMonth = lastIncludedDay.getUTCMonth() + 1;

  while (
    (year < endYear || (year === endYear && month <= endMonth)) &&
    months.length < 24
  ) {
    months.push({ year, month });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}
