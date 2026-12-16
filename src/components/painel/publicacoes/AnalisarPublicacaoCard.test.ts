import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { analyzePublicationText } from "@/lib/publicacoes/first-analysis";
import AnalisarPublicacaoCard, { taskFormHref } from "./AnalisarPublicacaoCard";

// Feature-074.7: cartão "Analisar uma publicação".
const html = (consultHref: string | null, consultHint: string | null = null) =>
  renderToStaticMarkup(
    createElement(AnalisarPublicacaoCard, { consultHref, consultHint }),
  );

describe("AnalisarPublicacaoCard", () => {
  it("prioriza o exemplo fictício e não pede OAB", () => {
    const out = html(null);
    expect(out).toContain("Analisar uma publicação");
    expect(out).toContain("Usar exemplo fictício");
    expect(out).toContain(
      "Da publicação à tarefa, sem redigitar o número do processo.",
    );
    expect(out).not.toContain("Consultar minhas publicações");
    expect(out).not.toMatch(/OAB/);
    // O exemplo vem antes das outras ações.
    expect(out.indexOf("Usar exemplo fictício")).toBeLessThan(
      out.indexOf("Analisar um texto"),
    );
  });

  it("oferece a consulta só quando o servidor indica o destino", () => {
    const out = html(
      "/painel/configuracoes/publicacoes",
      "Para consultar, informe a OAB e a UF do escritório.",
    );
    expect(out).toContain('href="/painel/configuracoes/publicacoes"');
    expect(out).toContain("Consultar minhas publicações");
  });

  it("a tarefa real leva só a chave da sugestão na URL, nunca o texto", () => {
    const text =
      "Processo 0000001-15.2026.8.21.0001. Intime-se a parte autora para se manifestar sobre os documentos juntados.";
    const href = taskFormHref(analyzePublicationText(text));
    expect(href).toBe(
      "/painel/acoes/novo?origem=publicacao&sugestao=documentos",
    );
    expect(href).not.toContain("0000001");
    expect(taskFormHref(analyzePublicationText("Publique-se."))).toBe(
      "/painel/acoes/novo?origem=publicacao",
    );
  });
});
