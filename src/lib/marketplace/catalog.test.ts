import { describe, expect, it } from "vitest";
import type { LandingOffer } from "@/lib/landing/offer";
import {
  assertContractingDisabled,
  attachCheckout,
  buildMarketplace,
  mergeRemoteModules,
} from "./catalog";

const offer: LandingOffer = {
  productKey: "erp_juridico",
  versionNumber: 4,
  currency: "BRL",
  promotionDays: null,
  packages: [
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
          limits: [{ label: "Processos ativos", unit: null, amount: 300 }],
        },
        {
          label: "Calculadora",
          write: true,
          planned: true,
          limits: [{ label: "Cálculos", unit: null, amount: 0 }],
        },
      ],
    },
  ],
  addons: [
    {
      key: "storage",
      label: "Armazenamento extra",
      summary: "+10 GB",
      packages: ["plus"],
      monthlyCents: 1990,
      yearlyCents: 19900,
    },
  ],
  services: [],
};

describe("marketplace do cliente", () => {
  it("não inventa catálogo quando a oferta pública não chega", () => {
    expect(buildMarketplace({ offer: null, plan: null })).toEqual({
      available: false,
      cards: [],
    });
  });

  it("usa o preço da oferta e não libera contratação", () => {
    const result = buildMarketplace({
      offer,
      plan: {
        packageCode: "plus",
        packageLabel: "Profissional",
        addonLabels: [],
      },
    });
    const storage = result.cards.find((card) => card.key === "storage");
    expect(storage).toMatchObject({
      priceCents: 1990,
      yearlyCents: 19900,
      state: "disponivel",
      purchasable: false,
    });
    expect(assertContractingDisabled(result.cards)).toBe(true);
  });

  it("separa incluído, em breve, contratado e incompatível", () => {
    const result = buildMarketplace({
      offer,
      plan: {
        packageCode: "free",
        packageLabel: "Basic",
        addonLabels: [],
      },
    });
    expect(
      result.cards.find((card) => card.name === "Processos"),
    ).toBeUndefined();
    expect(result.cards.find((card) => card.key === "storage")?.state).toBe(
      "incompativel",
    );

    const hired = buildMarketplace({
      offer,
      plan: {
        packageCode: "plus",
        packageLabel: "Profissional",
        addonLabels: ["Armazenamento extra"],
      },
    });
    expect(hired.cards.find((card) => card.key === "storage")?.state).toBe(
      "contratado",
    );
    expect(
      hired.cards.find((card) => card.name === "Calculadora"),
    ).toMatchObject({
      state: "em_breve",
      priceCents: null,
      limits: ["Cálculos: 0 (não incluído)"],
    });
  });

  it("acrescenta módulo publicado sem inventar preço e sem contratar", () => {
    const merged = mergeRemoteModules(
      [],
      [
        {
          key: "legal.calculator",
          name: "Calculadora Jurídica",
          summary: "Cálculos do escritório.",
          category: "Ferramentas jurídicas",
          state: "disponivel",
          monthlyCents: 2490,
          yearlyCents: null,
          limits: ["calculations: 20"],
          purchasable: false,
        },
      ],
    );
    expect(merged).toMatchObject([
      { key: "legal.calculator", priceCents: 2490, purchasable: false },
    ]);
  });

  it("contrata só o disponível que já tem checkout", () => {
    const result = buildMarketplace({
      offer,
      plan: {
        packageCode: "plus",
        packageLabel: "Profissional",
        addonLabels: [],
      },
    });
    const href = "https://leadforge.example/assinar?extra=storage";
    const linked = attachCheckout(
      result.cards,
      new Map([
        ["storage", href],
        ["incluso:Processos", href],
      ]),
    );
    expect(linked.find((card) => card.key === "storage")).toMatchObject({
      purchasable: true,
      href,
    });
    expect(
      linked.find((card) => card.key === "incluso:Processos"),
    ).toMatchObject({
      purchasable: false,
      href: null,
    });

    const otherPlan = buildMarketplace({
      offer,
      plan: {
        packageCode: "free",
        packageLabel: "Basic",
        addonLabels: [],
      },
    });
    const blocked = attachCheckout(
      otherPlan.cards,
      new Map([["storage", href]]),
    );
    expect(blocked.find((card) => card.key === "storage")).toMatchObject({
      state: "incompativel",
      purchasable: false,
      href: null,
    });
  });

  it("esconde extra fora de venda e usa o preço da versão do escritório", () => {
    const result = buildMarketplace({
      offer: {
        ...offer,
        addons: [
          ...offer.addons,
          {
            key: "monitoramento",
            label: "Monitoramento avançado",
            summary: null,
            packages: ["plus"],
            monthlyCents: 9900,
            yearlyCents: null,
            onSale: false,
          },
        ],
      },
      plan: {
        packageCode: "plus",
        packageLabel: "Profissional",
        addonLabels: [],
      },
      ownAddons: [{ key: "storage", monthlyCents: 1490, yearlyCents: null }],
    });
    const keys = result.cards.map((card) => card.key);
    expect(keys).not.toContain("monitoramento");
    const storage = result.cards.find((card) => card.key === "storage");
    expect(storage?.priceCents).toBe(1490);
    expect(storage?.state).toBe("disponivel");
  });

  it("extra que a LeadForge não oferece a este escritório fica incompatível", () => {
    const result = buildMarketplace({
      offer,
      plan: {
        packageCode: "plus",
        packageLabel: "Profissional",
        addonLabels: [],
      },
      ownAddons: [],
    });
    expect(result.cards.find((card) => card.key === "storage")?.state).toBe(
      "incompativel",
    );
  });
});
