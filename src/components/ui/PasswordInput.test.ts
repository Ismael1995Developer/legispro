import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PasswordInput, passwordToggleState } from "./PasswordInput";

// O Vitest deste repositório roda em node, sem DOM: aqui ficam a marcação
// inicial e a regra de cada estado. O clique (alternar, não enviar o
// formulário, manter o valor) é conferido no navegador em cada tela.

describe("PasswordInput", () => {
  it("começa oculto, com botão que não envia o formulário", () => {
    const html = renderToStaticMarkup(
      createElement(PasswordInput, {
        id: "nova",
        name: "password",
        autoComplete: "new-password",
        className: "w-full px-3",
        defaultValue: "Senha@Ficticia1",
      }),
    );
    expect(html).toContain('type="password"');
    expect(html).toContain('autoComplete="new-password"');
    expect(html).toContain('name="password"');
    expect(html).toContain('value="Senha@Ficticia1"');
    expect(html).toMatch(/class="block w-full px-3 pr-11"/);
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Mostrar senha"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-controls="nova"');
    expect(html).not.toContain('type="text"');
  });

  it("alterna o tipo do campo e o nome acessível juntos", () => {
    expect(passwordToggleState(false)).toEqual({
      type: "password",
      label: "Mostrar senha",
      pressed: false,
    });
    expect(passwordToggleState(true)).toEqual({
      type: "text",
      label: "Ocultar senha",
      pressed: true,
    });
  });

  it("desenha o ícone da esquerda dentro do contêiner do campo", () => {
    const html = renderToStaticMarkup(
      createElement(PasswordInput, {
        leadingIcon: createElement("svg", { "data-icone": "cadeado" }),
      }),
    );
    expect(html).toMatch(
      /^<div class="relative"><svg data-icone="cadeado"><\/svg><input/,
    );
  });

  it("o padding do ícone vence o padding direito da tela", () => {
    const html = renderToStaticMarkup(
      createElement(PasswordInput, { className: "pl-10 pr-4 py-3" }),
    );
    expect(html).toContain('class="block pl-10 py-3 pr-11"');
  });
});
