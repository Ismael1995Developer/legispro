import { describe, expect, it } from "vitest";
import {
  cadastroPeriodFromRange,
  cadastroPresetRange,
} from "./cadastro-period";

const now = new Date("2026-11-15T15:00:00Z");

describe("cadastroPresetRange", () => {
  it("este mês, este trimestre e este ano em novembro", () => {
    expect(cadastroPresetRange("month", now)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(cadastroPresetRange("quarter", now)).toEqual({
      from: "2026-10-01",
      to: "2026-12-31",
    });
    expect(cadastroPresetRange("year", now)).toEqual({
      from: "2026-01-01",
      to: "2026-12-31",
    });
  });
});

describe("cadastroPeriodFromRange", () => {
  it("vazio é todo o período e um intervalo solto é personalizado", () => {
    expect(cadastroPeriodFromRange("", "", now)).toBe("all");
    expect(cadastroPeriodFromRange("2026-11-01", "2026-11-30", now)).toBe(
      "month",
    );
    expect(cadastroPeriodFromRange("2026-01-02", "2026-01-10", now)).toBe(
      "custom",
    );
  });
});
