/**
 * Feature-064 — cartão do aviso de manutenção, só a parte estática: tem os
 * campos pedidos, não bloqueia a tela e trata o conteúdo como texto.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MaintenanceNoticeCard } from "./MaintenanceNotice";

const item = {
  id: "m1",
  title: "Atualização do servidor",
  body: "O LegisPro fica indisponível.\nSalve o que estiver fazendo.",
  startsAt: "2026-12-02T01:00:00.000Z",
  endsAt: "2026-12-02T02:30:00.000Z",
  showPopup: true,
  publishedAt: "2026-11-30T12:00:00.000Z",
  live: true,
};

const render = (over: Partial<typeof item> = {}) =>
  renderToStaticMarkup(
    createElement(MaintenanceNoticeCard, {
      item: { ...item, ...over },
      onClose: () => {},
    }),
  );

describe("aviso de manutenção (cartão)", () => {
  it("mostra título, mensagem, data e horário, 'Entendi' e o ícone de fechar", () => {
    const html = render();
    expect(html).toContain("Atualização do servidor");
    expect(html).toContain("O LegisPro fica indisponível.");
    expect(html).toContain(
      "Terça-feira, 1 de dezembro de 2026, das 22:00 às 23:30 (horário de Brasília)",
    );
    expect(html).toContain(">Entendi</button>");
    expect(html).toContain('aria-label="Fechar aviso de manutenção"');
  });

  it("não bloqueia: diálogo não modal, sem fundo escuro e sem foco automático", () => {
    const html = render();
    expect(html).toContain('aria-modal="false"');
    expect(html).not.toContain('aria-modal="true"');
    expect(html).not.toMatch(/inset-0/);
    expect(html).not.toMatch(/autofocus/i);
  });

  it("conteúdo é texto: HTML do título e da mensagem sai escapado", () => {
    const html = render({
      title: "<img src=x onerror=alert(1)>",
      body: "<script>alert(1)</script>",
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
  });

  it("no celular ocupa a largura com margem; no desktop fica no canto", () => {
    const html = render();
    expect(html).toContain("inset-x-3");
    expect(html).toContain("sm:right-4");
    expect(html).toContain("sm:top-20");
    expect(html).toContain("sm:w-[24rem]");
  });
});
