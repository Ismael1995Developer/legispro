import { describe, expect, it } from "vitest";
import { monthsInPeriod, resolveDashboardPeriod } from "./period";

const NOW = new Date("2026-08-10T15:00:00-03:00");

describe("resolveDashboardPeriod", () => {
  it("sem período informado, usa o mês corrente", () => {
    const range = resolveDashboardPeriod({}, NOW);
    expect(range).toMatchObject({ kind: "month", year: 2026, month: 8 });
    expect(range.start).toEqual(new Date("2026-08-01T00:00:00-03:00"));
    expect(range.end).toEqual(new Date("2026-09-01T00:00:00-03:00"));
    expect(range.previousStart).toEqual(new Date("2026-07-01T00:00:00-03:00"));
    expect(range.previousEnd).toEqual(range.start);
  });

  it("mês de janeiro: período anterior é dezembro do ano anterior", () => {
    const range = resolveDashboardPeriod(
      { kind: "month", year: 2026, month: 1 },
      NOW,
    );
    expect(range.previousYear).toBe(2025);
    expect(range.previousMonth).toBe(12);
    expect(range.previousStart).toEqual(new Date("2025-12-01T00:00:00-03:00"));
  });

  it("trimestre: calcula início/fim e trimestre anterior corretamente", () => {
    const range = resolveDashboardPeriod(
      { kind: "quarter", year: 2026, quarter: 3 },
      NOW,
    );
    expect(range.start).toEqual(new Date("2026-07-01T00:00:00-03:00"));
    expect(range.end).toEqual(new Date("2026-10-01T00:00:00-03:00"));
    expect(range.previousQuarter).toBe(2);
    expect(range.previousStart).toEqual(new Date("2026-04-01T00:00:00-03:00"));
  });

  it("1º trimestre: trimestre anterior é o 4º do ano anterior", () => {
    const range = resolveDashboardPeriod(
      { kind: "quarter", year: 2026, quarter: 1 },
      NOW,
    );
    expect(range.previousYear).toBe(2025);
    expect(range.previousQuarter).toBe(4);
    expect(range.previousStart).toEqual(new Date("2025-10-01T00:00:00-03:00"));
  });

  it("ano: calcula início/fim e ano anterior", () => {
    const range = resolveDashboardPeriod({ kind: "year", year: 2026 }, NOW);
    expect(range.start).toEqual(new Date("2026-01-01T00:00:00-03:00"));
    expect(range.end).toEqual(new Date("2027-01-01T00:00:00-03:00"));
    expect(range.previousYear).toBe(2025);
    expect(range.previousStart).toEqual(new Date("2025-01-01T00:00:00-03:00"));
  });
});

describe("monthsInPeriod", () => {
  it("ano: retorna os 12 meses de janeiro a dezembro", () => {
    const range = resolveDashboardPeriod({ kind: "year", year: 2026 }, NOW);
    const months = monthsInPeriod(range);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ year: 2026, month: 1 });
    expect(months[11]).toEqual({ year: 2026, month: 12 });
  });

  it("trimestre: retorna os 3 meses do trimestre", () => {
    const range = resolveDashboardPeriod(
      { kind: "quarter", year: 2026, quarter: 3 },
      NOW,
    );
    expect(monthsInPeriod(range)).toEqual([
      { year: 2026, month: 7 },
      { year: 2026, month: 8 },
      { year: 2026, month: 9 },
    ]);
  });

  it("mês: retorna os últimos 6 meses terminando no mês selecionado, cruzando o ano", () => {
    const range = resolveDashboardPeriod(
      { kind: "month", year: 2026, month: 2 },
      NOW,
    );
    expect(monthsInPeriod(range)).toEqual([
      { year: 2025, month: 9 },
      { year: 2025, month: 10 },
      { year: 2025, month: 11 },
      { year: 2025, month: 12 },
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
    ]);
  });
});
