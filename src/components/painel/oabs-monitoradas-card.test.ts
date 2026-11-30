/**
 * Bloco A2 — cartão "OABs monitoradas". Só a parte estática (sem rede): o
 * texto nunca diz "monitorada" no SIJ antes da confirmação da plataforma e
 * deixa claro que a OAB não dá acesso a sigilosos.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import OabsMonitoradasCard, { SIJ_LABEL } from "./OabsMonitoradasCard";

describe("cartão de OABs monitoradas", () => {
  it("só o status ACTIVE se chama 'monitorada'", () => {
    const monitorada = Object.entries(SIJ_LABEL).filter(([, label]) =>
      /monitorada/i.test(label),
    );
    expect(monitorada.map(([status]) => status)).toEqual(["ACTIVE"]);
    expect(SIJ_LABEL.REGISTERED).toMatch(/aguardando ativação/);
  });

  it("explica o alcance da OAB e tem campos rotulados", () => {
    const html = renderToStaticMarkup(createElement(OabsMonitoradasCard));
    expect(html).toContain("OABs monitoradas");
    expect(html).toContain("não dá acesso a");
    for (const id of ["oab-numero", "oab-uf", "oab-label"]) {
      expect(html).toContain(`for="${id}"`);
      expect(html).toContain(`id="${id}"`);
    }
  });
});
