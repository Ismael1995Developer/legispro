/**
 * Acessibilidade do Guia Inteligente por renderização no servidor (o projeto
 * não usa DOM nos testes): o ícone é um botão com nome, estado e relação com o
 * balão; o balão só existe aberto; sem provider, nada abre sozinho.
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import HelpHint, { latestGuide } from "./HelpHint";
import AprendizadoSettings from "./AprendizadoSettings";
import { GUIDES, GUIDE_AREAS } from "@/lib/aprendizado/guides";

describe("HelpHint (SSR)", () => {
  const html = renderToStaticMarkup(
    createElement(HelpHint, { guide: "departamentos.gestores" }),
  );

  it("o ícone é um botão rotulado, fechado e que anuncia o balão", () => {
    expect(html).toContain("<button");
    expect(html).toContain('type="button"');
    expect(html).toContain(
      `aria-label="Ajuda: ${latestGuide("departamentos.gestores")!.title}"`,
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-haspopup="dialog"');
    // O desenho do ícone é decorativo.
    expect(html).toContain('aria-hidden="true"');
  });

  it("fechado, o balão não existe (nada abre sozinho no servidor)", () => {
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain("Entendi");
  });

  it("mostra a área que a orientação explica, ainda fechado", () => {
    const withChild = renderToStaticMarkup(
      createElement(
        HelpHint,
        { guide: "acoes.quadro" },
        createElement("span", null, "Gestão de ações"),
      ),
    );
    expect(withChild).toContain("Gestão de ações");
    expect(withChild).toContain('aria-expanded="false"');
  });

  it("chave desconhecida não quebra a tela: nada é desenhado", () => {
    expect(
      renderToStaticMarkup(createElement(HelpHint, { guide: "nao.existe" })),
    ).toBe("");
  });

  it("teclado, toque e não-bloqueio estão no componente", () => {
    const src = readFileSync(
      new URL("./HelpHint.tsx", import.meta.url),
      "utf8",
    );
    // Só o mouse conta como hover (o toque emula mouseenter antes do clique).
    expect(src).toContain('event.pointerType === "mouse"');
    expect(src).toContain('event.key === "Escape"');
    expect(src).toContain('aria-modal="false"');
    // Alvo de toque maior em telas de toque.
    expect(src).toContain("pointer:coarse");
    // Não prende o foco nem escurece a tela.
    expect(src).not.toMatch(/focus-trap|fixed inset-0|overflow = "hidden"/);
  });
});

describe("Configurações → Aprendizado (SSR)", () => {
  const html = renderToStaticMarkup(createElement(AprendizadoSettings));

  it("tem o interruptor, o reinício e a consulta de todas as orientações", () => {
    expect(html).toContain('role="switch"');
    expect(html).toContain("Orientações automáticas");
    expect(html).toContain("Reiniciar aprendizado");
    expect(html).toContain("Consultar orientações");
    for (const area of Object.values(GUIDE_AREAS)) {
      expect(html).toContain(area);
    }
    for (const g of GUIDES) expect(html).toContain(g.title);
  });

  it("o interruptor é nomeado pelo título e fica travado até carregar", () => {
    expect(html).toContain('aria-labelledby="aprendizado-ativar"');
    expect(html).toMatch(
      /role="switch"[^>]*disabled|disabled[^>]*role="switch"/,
    );
  });

  it("a consulta usa details/summary (teclado e leitor de tela nativos)", () => {
    expect(html).toContain("<details>");
    expect(html).toContain("<summary");
  });
});
