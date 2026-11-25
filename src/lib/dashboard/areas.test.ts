import { describe, expect, it } from "vitest";
import { labelAreaSlices } from "./areas";

describe("processos por área", () => {
  it("traduz o código e ordena pela quantidade", () => {
    expect(
      labelAreaSlices([
        { area: "civil", count: 2 },
        { area: "trabalhista", count: 9 },
        { area: "familia", count: 0 },
        { area: "desconhecida", count: 1 },
      ]),
    ).toEqual([
      { area: "trabalhista", label: "Trabalhista", count: 9 },
      { area: "civil", label: "Cível", count: 2 },
      { area: "desconhecida", label: "desconhecida", count: 1 },
    ]);
  });
});
