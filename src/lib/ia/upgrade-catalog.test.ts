import { describe, expect, it } from "vitest";
import { composeUpgradeCatalog, reconcileSummary } from "./upgrade-catalog";
import type { LandingOffer } from "@/lib/landing/offer";

const offer = {
  productKey: "erp_juridico",
  versionNumber: 1,
  currency: "BRL",
  promotionDays: null,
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

describe("A5.7 — extras: status honesto e unidade coerente", () => {
  const base = {
    offer,
    extras: null,
    modules: ["essencial"],
    planoUrl: "https://lf.test/conta/plano",
    checkoutBase: "https://lf.test",
  };

  it("reconcileSummary descarta resumo de outro recurso (processos × usuários)", () => {
    expect(reconcileSummary("Processos adicionais", "+50 Usuários")).toEqual({
      summary: null,
      conflict: true,
    });
    expect(reconcileSummary("Usuário adicional", "+1 Usuário")).toEqual({
      summary: "+1 Usuário",
      conflict: false,
    });
    expect(reconcileSummary("Espaço adicional", null).conflict).toBe(false);
    expect(
      reconcileSummary("OAB adicional", "+1 OABs monitoradas (DJEN)").conflict,
    ).toBe(false);
  });

  it("extra agendado ou à venda não aparece como ativo", () => {
    const catalog = composeUpgradeCatalog({
      ...base,
      plano: {
        subscription: { packageCode: "free", packageLabel: "Essencial" },
        addons: [{ label: "Publicações e intimações", status: "scheduled" }],
      },
    });
    const sij = catalog.addons.find((a) => a.key === "sij");
    expect(sij?.status).toBe("scheduled");
    expect(sij?.active).toBe(false);
  });

  it("extra com saída agendada segue ativo até a renovação", () => {
    const catalog = composeUpgradeCatalog({
      ...base,
      plano: {
        subscription: { packageCode: "free", packageLabel: "Essencial" },
        addons: [
          { label: "Publicações e intimações", status: "removal_scheduled" },
        ],
      },
    });
    const sij = catalog.addons.find((a) => a.key === "sij");
    expect(sij?.status).toBe("removing");
    expect(sij?.active).toBe(true);
  });

  it("planos para comparação marcam atual, upgrade e menor", () => {
    const catalog = composeUpgradeCatalog({
      ...base,
      plano: {
        subscription: { packageCode: "plus", packageLabel: "Profissional" },
        addons: [],
      },
    });
    expect(catalog.plans.map((p) => [p.code, p.relation])).toEqual([
      ["free", "downgrade"],
      ["plus", "current"],
      ["premium", "upgrade"],
    ]);
    expect(
      catalog.plans.find((p) => p.relation === "current")?.href,
    ).toBeNull();
  });
});
