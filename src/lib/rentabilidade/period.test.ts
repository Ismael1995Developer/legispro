import { describe, expect, it } from "vitest";
import {
  monthsInRentabilidadePeriod,
  resolveRentabilidadePeriod,
} from "./period";

describe("monthsInRentabilidadePeriod", () => {
  it("mês: mostra 6 meses terminando no selecionado (contexto de tendência, como o Dashboard)", () => {
    const range = resolveRentabilidadePeriod({
      kind: "month",
      year: 2026,
      month: 8,
    });
    expect(monthsInRentabilidadePeriod(range)).toEqual([
      { year: 2026, month: 3 },
      { year: 2026, month: 4 },
      { year: 2026, month: 5 },
      { year: 2026, month: 6 },
      { year: 2026, month: 7 },
      { year: 2026, month: 8 },
    ]);
  });

  it("mês: cruza o ano corretamente (janeiro puxa até agosto do ano anterior)", () => {
    const range = resolveRentabilidadePeriod({
      kind: "month",
      year: 2026,
      month: 1,
    });
    expect(monthsInRentabilidadePeriod(range)).toEqual([
      { year: 2025, month: 8 },
      { year: 2025, month: 9 },
      { year: 2025, month: 10 },
      { year: 2025, month: 11 },
      { year: 2025, month: 12 },
      { year: 2026, month: 1 },
    ]);
  });

  it("trimestre: exatamente os 3 meses do trimestre, sem mês extra vazio (end é exclusivo)", () => {
    const range = resolveRentabilidadePeriod({
      kind: "quarter",
      year: 2026,
      quarter: 3,
    });
    expect(monthsInRentabilidadePeriod(range)).toEqual([
      { year: 2026, month: 7 },
      { year: 2026, month: 8 },
      { year: 2026, month: 9 },
    ]);
  });

  it("ano: os 12 meses, sem janeiro do ano seguinte vazando (end é exclusivo)", () => {
    const range = resolveRentabilidadePeriod({ kind: "year", year: 2026 });
    const months = monthsInRentabilidadePeriod(range);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ year: 2026, month: 1 });
    expect(months[11]).toEqual({ year: 2026, month: 12 });
  });

  it("personalizado: cobre exatamente os meses tocados pelo intervalo", () => {
    const range = resolveRentabilidadePeriod({
      kind: "custom",
      from: "2026-06-15",
      to: "2026-08-02",
    });
    expect(monthsInRentabilidadePeriod(range)).toEqual([
      { year: 2026, month: 6 },
      { year: 2026, month: 7 },
      { year: 2026, month: 8 },
    ]);
  });
});
