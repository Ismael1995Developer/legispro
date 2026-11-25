import { describe, expect, it } from "vitest";
import { composeUpgradeCatalog } from "./upgrade-catalog";
import type { LandingOffer } from "@/lib/landing/offer";

const offer = {
  productKey: "erp_juridico",
  versionNumber: 1,
  currency: "BRL",
  packages: [
    {
      code: "free",
      label: "Essencial",
      monthlyCents: 0,
      yearlyCents: null,
      modules: [],
    },
    {
      code: "plus",
      label: "Profissional",
      monthlyCents: 18900,
      yearlyCents: null,
      modules: [
        {
          label: "Processos",
          write: true,
          planned: false,
          limits: [{ label: "Processos ativos", unit: null, amount: 200 }],
        },
      ],
    },
    {
      code: "premium",
      label: "Premium",
      monthlyCents: 34900,
      yearlyCents: null,
      modules: [],
    },
  ],
  addons: [
    {
      key: "sij",
      label: "Publicações e intimações",
      summary: "Caixa automática",
      packages: ["free"],
      monthlyCents: 4900,
      yearlyCents: null,
    },
  ],
  services: [
    {
      key: "treinamento",
      label: "Treinamento individual — 1 hora",
      amountCents: 9900,
    },
    {
      key: "planilha",
      label: "Importação de até 500 processos por planilha",
      amountCents: 7900,
    },
    { key: "migracao", label: "Migração assistida", amountCents: 14900 },
  ],
} as LandingOffer;

describe("catálogo de upgrade", () => {
  it("no plano essencial mostra os outros dois planos e todos os serviços", () => {
    const catalog = composeUpgradeCatalog({
      offer,
      extras: {
        services: [
          {
            key: "treinamento",
            label: "Treinamento individual — 1 hora",
            amountCents: 9900,
          },
        ],
      },
      plano: {
        subscription: { packageCode: "free", packageLabel: "Essencial" },
        addons: [],
      },
      modules: ["essencial"],
      planoUrl: "https://lf.test/conta/plano?produto=erp_juridico",
      checkoutBase: "https://lf.test",
    });

    expect(catalog.upgrades.map((item) => item.label)).toEqual([
      "Profissional",
      "Premium",
    ]);
    expect(catalog.upgrades[0]?.href).toContain("plano=plus");
    expect(catalog.addons.map((item) => item.key)).toEqual(["sij"]);
    expect(catalog.services.map((item) => item.key)).toEqual([
      "treinamento",
      "planilha",
      "migracao",
    ]);
    expect(
      catalog.services.every((item) => item.href?.includes("servico=")),
    ).toBe(true);
  });

  it("serviço já contratado no plano fica liberado", () => {
    const catalog = composeUpgradeCatalog({
      offer,
      extras: null,
      plano: {
        subscription: { packageCode: "plus", packageLabel: "Profissional" },
        addons: [{ label: "Publicações e intimações", status: "active" }],
      },
      modules: ["essencial", "sij"],
      planoUrl: "https://lf.test/conta/plano",
      checkoutBase: "https://lf.test",
    });
    expect(catalog.upgrades.map((item) => item.key)).toEqual(["premium"]);
    expect(catalog.addons[0]?.active).toBe(true);
  });
});
