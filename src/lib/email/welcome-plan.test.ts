import { describe, expect, it } from "vitest";
import { parseWelcomePlan } from "./welcome-plan";

const upgrade = {
  title: "Conheça o plano Plus",
  priceLabel: "R$ 119,90/mês, a partir da próxima renovação.",
  highlights: ["Usuários: até 5"],
  url: "https://leadforgedigital.com.br/conta/plano?produto=erp_juridico&plano=plus&ciclo=monthly",
  cta: "Quero o Plus",
};

describe("parseWelcomePlan (Feature-037)", () => {
  it("aceita plano e oferta da LeadForge", () => {
    expect(parseWelcomePlan({ label: "Basic", upgrade }, {})).toEqual({
      label: "Basic",
      upgrade,
    });
  });

  it("sem campo ou campo inválido: null (o provision segue)", () => {
    expect(parseWelcomePlan(undefined, {})).toBeNull();
    expect(parseWelcomePlan({ label: "" }, {})).toBeNull();
    expect(parseWelcomePlan("x", {})).toBeNull();
  });

  it("link fora da LeadForge derruba só a oferta", () => {
    const out = parseWelcomePlan(
      {
        label: "Basic",
        upgrade: { ...upgrade, url: "https://golpe.example/x" },
      },
      {},
    );
    expect(out).toEqual({ label: "Basic", upgrade: null });
  });

  it("aceita o domínio da ponte configurada (ex.: homologação)", () => {
    const url = "http://localhost:3000/conta/plano?produto=erp_juridico";
    const out = parseWelcomePlan(
      { label: "Plus", upgrade: { ...upgrade, url } },
      { LEADFORGE_BRIDGE_URL: "http://localhost:3000" },
    );
    expect(out?.upgrade?.url).toBe(url);
  });

  it("limita a lista de destaques", () => {
    const out = parseWelcomePlan(
      {
        label: "Basic",
        upgrade: { ...upgrade, highlights: ["a", "b", "c", "d", "e"] },
      },
      {},
    );
    expect(out).toBeNull();
  });
});
