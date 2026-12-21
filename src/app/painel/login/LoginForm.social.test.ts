import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Feature-076.8 — botão do Google na tela de login (renderização no servidor).
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("next/image", () => ({
  default: (props: { alt: string }) => createElement("img", { alt: props.alt }),
}));

import LoginForm from "./LoginForm";

const render = (socialVias?: readonly "google"[]) =>
  renderToStaticMarkup(createElement(LoginForm, { socialVias }));

describe("login do LegisPro com o Google (076.8)", () => {
  it("desligado: a tela fica como antes, sem botão social", () => {
    for (const html of [render(), render([])]) {
      expect(html).not.toContain("Continuar com o Google");
      expect(html).not.toContain("/painel/login/leadforge");
      expect(html).toContain('action="/api/auth/login"');
    }
  });

  it("ligado: link para a ponte com via=google, sem aviso de titular, sem Microsoft; senha intacta", () => {
    const html = render(["google"]);
    expect(html).toContain('href="/painel/login/leadforge?via=google"');
    expect(html).toContain("Continuar com o Google");
    // O Google leva direto ao acesso certo: sem aviso restritivo abaixo do botão.
    expect(html).not.toContain("Só para o titular");
    expect(html).not.toMatch(/Microsoft/);
    // O botão vem antes do formulário de senha, que continua igual.
    expect(html.indexOf("Continuar com o Google")).toBeLessThan(
      html.indexOf('action="/api/auth/login"'),
    );
    expect(html).toContain('type="password"');
    expect(html).toContain('name="website"');
  });
});
