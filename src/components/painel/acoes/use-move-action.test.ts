import { describe, expect, it } from "vitest";
import { shiftStageCount } from "./use-move-action";

describe("A5.1C — contagem real ao mover", () => {
  it("tira 1 da origem e põe 1 no destino", () => {
    expect(shiftStageCount({ 1: 3, 2: 0 }, 1, 2)).toEqual({ 1: 2, 2: 1 });
  });
  it("nunca fica negativa e cria a etapa que faltava", () => {
    expect(shiftStageCount({ 1: 0 }, 1, 9)).toEqual({ 1: 0, 9: 1 });
  });
  it("lista sem contagem (visão lista) segue sem contagem", () => {
    expect(shiftStageCount(undefined, 1, 2)).toBeUndefined();
  });
});
