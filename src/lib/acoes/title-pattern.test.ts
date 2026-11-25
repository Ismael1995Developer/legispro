import { describe, expect, it } from "vitest";
import { titleSuggestion } from "./title-pattern";

describe("titleSuggestion", () => {
  it("usa reclamante e reclamada só no trabalhista", () => {
    const hint = titleSuggestion("Reclamatória trabalhista", null);
    expect(hint.example).toContain("reclamante");
    expect(hint.example).toContain("reclamada");
    expect(hint.example).toContain("Reclamatória trabalhista");
  });

  it("no cível fala autor e réu, mesmo com fluxo trabalhista", () => {
    const hint = titleSuggestion("Cobrança", "trabalhista");
    expect(hint.example).toContain("autor");
    expect(hint.example).toContain("réu");
    expect(hint.example).not.toContain("reclamante");
  });

  it("sem tipo da lista, segue a área do fluxo", () => {
    const hint = titleSuggestion("Peça avulsa", "previdenciario");
    expect(hint.example).toContain("segurado");
    expect(hint.example).toContain("INSS");
  });

  it("sem tipo e sem fluxo, o exemplo fica neutro", () => {
    const hint = titleSuggestion("", null);
    expect(hint.example).toContain("quem pede");
    expect(hint.example).not.toContain("reclamada");
  });

  it("tributário, público e consumidor não usam reclamante", () => {
    expect(titleSuggestion("Direito Tributário", null).example).toContain(
      "contribuinte",
    );
    expect(titleSuggestion("Mandado de segurança", null).example).toContain(
      "impetrante",
    );
    expect(titleSuggestion("Plano de saúde", "trabalhista").example).toContain(
      "consumidor",
    );
    expect(
      titleSuggestion("Plano de saúde", "trabalhista").example,
    ).not.toContain("reclamante");
  });

  it("inventário não usa polo x", () => {
    expect(titleSuggestion("Inventário judicial", null).example).toContain(
      "Espólio",
    );
  });
});
