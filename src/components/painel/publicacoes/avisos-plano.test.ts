import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RESTRICTED_CONTENT_MESSAGE } from "@/lib/publicacoes/text";
import AvisoConteudoRestrito from "./AvisoConteudoRestrito";
import SijForaDoPlano from "./SijForaDoPlano";

const UPGRADE = "/painel/configuracoes/upgrade-extras";
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(el).replace(/\s+/g, " ");

describe("SijForaDoPlano", () => {
  it("diz o que já está incluído e o que o upgrade acrescenta", () => {
    const out = html(createElement(SijForaDoPlano, { podeContratar: true }));
    expect(out).toContain("Já incluído no seu plano");
    expect(out).toContain("Diário de Justiça Eletrônico Nacional");
    expect(out).toContain("processos com sigilo");
    expect(out).toContain("continua restrito à consulta no tribunal");
    expect(out).toContain(`href="${UPGRADE}"`);
  });

  it("não oferece extra avulso, e quem não é admin não vê o botão", () => {
    const out = html(createElement(SijForaDoPlano, { podeContratar: false }));
    expect(out).not.toMatch(/à parte|adicional|Basic/i);
    expect(out).not.toContain("href=");
  });
});

describe("AvisoConteudoRestrito", () => {
  const render = (convidar: boolean, podeContratar: boolean) =>
    html(createElement(AvisoConteudoRestrito, { convidar, podeContratar }));

  it("com o módulo no plano mostra só a mensagem de sigilo", () => {
    const out = render(false, true);
    expect(out).toContain(RESTRICTED_CONTENT_MESSAGE);
    expect(out).not.toContain("monitoramento jurídico avançado");
    expect(out).not.toContain("href=");
  });

  it("sem o módulo convida; o link é só do admin", () => {
    for (const admin of [true, false]) {
      const out = render(true, admin);
      expect(out).toContain(RESTRICTED_CONTENT_MESSAGE);
      expect(out).toContain("monitoramento jurídico avançado");
      expect(out.includes(`href="${UPGRADE}"`)).toBe(admin);
    }
  });
});
