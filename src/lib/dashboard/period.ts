/**
 * Período global do Dashboard executivo — mensal, trimestral ou anual,
 * sempre calculado em São Paulo. Cada período carrega também o período
 * ANTERIOR equivalente (mês passado / trimestre passado / ano passado),
 * usado nos comparativos ("+12% em relação ao mês anterior").
 */
import { dateKeyInSaoPaulo, startOfSaoPauloDate } from "./date";

export type DashboardPeriodKind = "month" | "quarter" | "year";

export interface DashboardPeriodRange {
  kind: DashboardPeriodKind;
  year: number;
  /** 1-12, presente só quando kind === "month". */
  month?: number;
  /** 1-4, presente só quando kind === "quarter". */
  quarter?: number;
  /** [start, end) do período atual. */
  start: Date;
  end: Date;
  /** [previousStart, previousEnd) do período imediatamente anterior. */
  previousStart: Date;
  previousEnd: Date;
  previousYear: number;
  previousMonth?: number;
  previousQuarter?: number;
}

export interface DashboardPeriodInput {
  kind?: string;
  year?: number;
  month?: number;
  quarter?: number;
}

const pad = (value: number) => String(value).padStart(2, "0");

function monthRange(year: number, month: number): { start: Date; end: Date } {
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return {
    start: startOfSaoPauloDate(`${year}-${pad(month)}-01`),
    end: startOfSaoPauloDate(`${nextYear}-${pad(nextMonth)}-01`),
  };
}

function quarterStartMonth(quarter: number): number {
  return (quarter - 1) * 3 + 1;
}

export function resolveDashboardPeriod(
  input: DashboardPeriodInput,
  now = new Date(),
): DashboardPeriodRange {
  const [currentYear, currentMonth] = dateKeyInSaoPaulo(now)
    .split("-")
    .map(Number);
  const kind: DashboardPeriodKind =
    input.kind === "quarter" || input.kind === "year" ? input.kind : "month";
  const year = input.year ?? currentYear;

  if (kind === "year") {
    const start = startOfSaoPauloDate(`${year}-01-01`);
    const end = startOfSaoPauloDate(`${year + 1}-01-01`);
    return {
      kind,
      year,
      start,
      end,
      previousStart: startOfSaoPauloDate(`${year - 1}-01-01`),
      previousEnd: start,
      previousYear: year - 1,
    };
  }

  if (kind === "quarter") {
    const currentQuarter = Math.floor((currentMonth - 1) / 3) + 1;
    const quarter =
      input.quarter && input.quarter >= 1 && input.quarter <= 4
        ? input.quarter
        : currentQuarter;
    const start = monthRange(year, quarterStartMonth(quarter)).start;
    const end = monthRange(year, quarterStartMonth(quarter) + 2).end;
    let previousQuarter = quarter - 1;
    let previousYear = year;
    if (previousQuarter < 1) {
      previousQuarter = 4;
      previousYear = year - 1;
    }
    return {
      kind,
      year,
      quarter,
      start,
      end,
      previousStart: monthRange(
        previousYear,
        quarterStartMonth(previousQuarter),
      ).start,
      previousEnd: start,
      previousYear,
      previousQuarter,
    };
  }

  const month =
    input.month && input.month >= 1 && input.month <= 12
      ? input.month
      : currentMonth;
  const { start, end } = monthRange(year, month);
  const previousMonth = month === 1 ? 12 : month - 1;
  const previousYear = month === 1 ? year - 1 : year;
  return {
    kind,
    year,
    month,
    start,
    end,
    previousStart: monthRange(previousYear, previousMonth).start,
    previousEnd: start,
    previousYear,
    previousMonth,
  };
}

/** Os meses (1-12, ano) cobertos por um período — usado para montar séries
 * mensais de gráfico (ano: 12 meses; trimestre: 3 meses; mês: os últimos 6
 * meses até o mês selecionado, para dar contexto de tendência). */
export function monthsInPeriod(
  range: DashboardPeriodRange,
): { year: number; month: number }[] {
  if (range.kind === "year") {
    return Array.from({ length: 12 }, (_, index) => ({
      year: range.year,
      month: index + 1,
    }));
  }
  if (range.kind === "quarter") {
    const startMonth = quarterStartMonth(range.quarter!);
    return Array.from({ length: 3 }, (_, index) => {
      const month = startMonth + index;
      return { year: range.year, month };
    });
  }
  // month: os últimos 6 meses terminando no mês selecionado.
  const months: { year: number; month: number }[] = [];
  let year = range.year;
  let month = range.month!;
  for (let index = 0; index < 6; index += 1) {
    months.unshift({ year, month });
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
  }
  return months;
}
