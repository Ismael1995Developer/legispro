import { describe, it, expect } from "vitest";
import { startOfToday, addDays, daysBetween } from "./date";

describe("startOfToday", () => {
  it("zera horas/minutos/segundos", () => {
    const d = startOfToday(new Date("2026-06-18T14:35:21"));
    expect(d.getHours()).toBe(0);
    expect(d.getMinutes()).toBe(0);
    expect(d.getSeconds()).toBe(0);
    expect(d.getDate()).toBe(18);
  });
});

describe("addDays", () => {
  it("soma e subtrai dias sem mutar a base", () => {
    const base = new Date("2026-06-18T00:00:00");
    expect(addDays(base, 7).getDate()).toBe(25);
    expect(addDays(base, -1).getDate()).toBe(17);
    expect(base.getDate()).toBe(18); // não mutou
  });

  it("vira o mês corretamente", () => {
    const base = new Date("2026-06-28T00:00:00");
    const r = addDays(base, 5);
    expect(r.getMonth()).toBe(6); // julho (0-based)
    expect(r.getDate()).toBe(3);
  });
});

describe("daysBetween", () => {
  it("conta dias inteiros entre datas", () => {
    const a = new Date("2026-06-18T00:00:00");
    const b = new Date("2026-06-25T00:00:00");
    expect(daysBetween(a, b)).toBe(7);
    expect(daysBetween(b, a)).toBe(-7);
  });
});
