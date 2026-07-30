import { describe, it, expect } from "vitest";
import { resolveShadowCategory, type ExistingShadow } from "./google-shadow";

describe("resolveShadowCategory", () => {
  it("classifica automaticamente quando não há sombra existente", () => {
    const r = resolveShadowCategory(
      { title: "Audiência de instrução", description: null },
      undefined,
    );
    expect(r).toEqual({ category: "AUDIENCIA", categorySource: "AUTO" });
  });

  it("reclassifica no resync enquanto a categoria for AUTO", () => {
    const existing: ExistingShadow = {
      id: 1,
      googleEventId: "abc",
      category: "OUTRO",
      categorySource: "AUTO",
    };
    // Título mudou no Google e agora bate com outra regra — deve atualizar.
    const r = resolveShadowCategory(
      { title: "Reunião com o cliente (Zoom)", description: null },
      existing,
    );
    expect(r).toEqual({ category: "REUNIAO", categorySource: "AUTO" });
  });

  it("preserva a categoria manual mesmo que o título mude no Google", () => {
    const existing: ExistingShadow = {
      id: 1,
      googleEventId: "abc",
      category: "PERICIA",
      categorySource: "MANUAL",
    };
    const r = resolveShadowCategory(
      { title: "Reunião de alinhamento", description: null },
      existing,
    );
    expect(r).toEqual({ category: "PERICIA", categorySource: "MANUAL" });
  });
});
