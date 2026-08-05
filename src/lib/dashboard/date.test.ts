import { describe, expect, it } from "vitest";
import {
  addDays,
  dashboardPeriods,
  dateKeyInSaoPaulo,
  daysBetween,
  saoPauloDateRange,
  startOfToday,
} from "./date";

describe("períodos do Dashboard em São Paulo", () => {
  it("mantém a data civil de São Paulo perto da virada em UTC", () => {
    const now = new Date("2026-08-05T02:30:00.000Z");
    expect(dateKeyInSaoPaulo(now)).toBe("2026-08-04");
    expect(startOfToday(now).toISOString()).toBe("2026-08-04T03:00:00.000Z");
  });

  it("gera limites exclusivos de hoje, sete dias, trinta dias e mês", () => {
    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    expect(periods.todayKey).toBe("2026-08-05");
    expect(periods.tomorrowStart.toISOString()).toBe(
      "2026-08-06T03:00:00.000Z",
    );
    expect(periods.next7EndKey).toBe("2026-08-11");
    expect(periods.next30EndKey).toBe("2026-09-03");
    expect(periods.monthStart.toISOString()).toBe("2026-08-01T03:00:00.000Z");
    expect(periods.nextMonthStart.toISOString()).toBe(
      "2026-09-01T03:00:00.000Z",
    );
  });

  it("converte o fim inclusivo da UI em limite exclusivo na consulta", () => {
    expect(saoPauloDateRange("2026-08-01", "2026-08-31")).toEqual({
      gte: new Date("2026-08-01T03:00:00.000Z"),
      lt: new Date("2026-09-01T03:00:00.000Z"),
    });
  });
});

describe("operações de dia", () => {
  it("soma e subtrai dias sem mutar a base", () => {
    const base = new Date("2026-06-18T03:00:00.000Z");
    expect(addDays(base, 7).toISOString()).toBe("2026-06-25T03:00:00.000Z");
    expect(addDays(base, -1).toISOString()).toBe("2026-06-17T03:00:00.000Z");
    expect(base.toISOString()).toBe("2026-06-18T03:00:00.000Z");
  });

  it("conta dias inteiros entre datas", () => {
    const a = new Date("2026-06-18T03:00:00.000Z");
    const b = new Date("2026-06-25T03:00:00.000Z");
    expect(daysBetween(a, b)).toBe(7);
    expect(daysBetween(b, a)).toBe(-7);
  });
});
