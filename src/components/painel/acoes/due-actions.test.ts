import { describe, expect, it } from "vitest";
import {
  isWeekendKey,
  parseDueInput,
  postponeOptions,
  shortDateBR,
} from "./due-actions";

const today = "2026-12-17"; // quinta-feira

describe("postponeOptions", () => {
  it("prazo futuro: soma a partir do prazo atual", () => {
    const options = postponeOptions("2026-12-21T15:00:00.000Z", today);
    expect(options.map((o) => o.dateKey)).toEqual([
      "2026-12-22",
      "2026-12-24",
      "2026-12-28",
    ]);
  });

  it("prazo vencido: soma a partir de hoje (não continua vencido)", () => {
    const options = postponeOptions("2026-12-10T15:00:00.000Z", today);
    expect(options[0].dateKey).toBe("2026-12-18");
  });

  it("sem prazo: parte de hoje", () => {
    expect(postponeOptions(null, today)[0].dateKey).toBe("2026-12-18");
  });

  it("avisa quando o atalho cai em fim de semana", () => {
    // 17/12 + 3 = domingo 20/12
    const [, three] = postponeOptions(null, today);
    expect(three.dateKey).toBe("2026-12-20");
    expect(three.weekend).toBe(true);
  });
});

describe("datas curtas", () => {
  it("dia da semana e data", () => {
    expect(shortDateBR("2026-12-18")).toBe("sex, 18/12");
  });

  it("sábado e domingo são fim de semana", () => {
    expect(isWeekendKey("2026-12-19")).toBe(true);
    expect(isWeekendKey("2026-12-20")).toBe(true);
    expect(isWeekendKey("2026-12-21")).toBe(false);
  });
});

describe("parseDueInput", () => {
  it("aceita só dia que existe", () => {
    expect(parseDueInput("2026-12-31")).toBe("2026-12-31");
    expect(parseDueInput("2026-02-31")).toBeNull();
    expect(parseDueInput("")).toBeNull();
  });
});
