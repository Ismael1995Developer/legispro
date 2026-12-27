import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  annualSavings,
  fetchLandingOffer,
  formatBRL,
  hasModule,
  includesDjenPublications,
  includesOabMonitoring,
  landingOfferSchema,
  limitText,
  oabAvailability,
  packageLimits,
  priceFor,
  readLeadforgeBase,
  resetOfferCache,
  subscribeUrl,
  trialAnnouncement,
  trialStartUrl,
  visibleTrialDays,
  type LandingPackage,
} from "./offer";

const ENV = { LEADFORGE_BRIDGE_URL: "https://lf.test/" };

function pkg(over: Partial<LandingPackage> = {}): LandingPackage {
  return {
    code: "plus",
    label: "Plus",
    monthlyCents: 18900,
    yearlyCents: 210000,
    modules: [
      {
        label: "Essencial",
        write: true,
        planned: false,
        limits: [{ label: "Usuários", unit: null, amount: 5 }],
      },
      {
        label: "Processos",
        write: true,
        planned: false,
        limits: [{ label: "Processos ativos", unit: null, amount: 300 }],
      },
      {
        label: "Documentos",
        write: true,
        planned: false,
        limits: [{ label: "Armazenamento", unit: "GB", amount: 20 }],
      },
    ],
    ...over,
  };
}

const OFFER = {
  productKey: "erp_juridico",
  versionNumber: 4,
  currency: "BRL",
  packages: [
    pkg({ code: "free", label: "Basic" }),
    pkg(),
    pkg({ code: "premium", label: "Premium" }),
  ],
  addons: [],
  services: [],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe("visibleTrialDays", () => {
  it("trial desligado não anuncia os dias da versão", () => {
    expect(visibleTrialDays({ trialDays: 0, promotionDays: 14 })).toBeNull();
    expect(trialAnnouncement({ trialDays: 0, promotionDays: 14 })).toBe("off");
    expect(visibleTrialDays({ trialDays: 7, promotionDays: 14 })).toBe(7);
    expect(trialAnnouncement({ trialDays: 7, promotionDays: 14 })).toBe(7);
  });

  it("Feature-074: estado explícito nunca cai no teto da versão", () => {
    // Falha de leitura na LeadForge: 0 dias + unknown não é "desligado".
    expect(
      trialAnnouncement({
        trialDays: 0,
        promotionDays: 90,
        trialStatus: "unknown",
      }),
    ).toBe("unknown");
    expect(
      trialAnnouncement({
        trialDays: 0,
        promotionDays: 90,
        trialStatus: "off",
      }),
    ).toBe("off");
    expect(
      trialAnnouncement({ trialDays: 7, promotionDays: 90, trialStatus: "on" }),
    ).toBe(7);
    // "on" sem dias válidos não anuncia o teto.
    expect(
      trialAnnouncement({ trialDays: 0, promotionDays: 90, trialStatus: "on" }),
    ).toBe("unknown");
  });

  it("Feature-074: schema aceita trialStatus e ignora valor estranho", () => {
    expect(
      landingOfferSchema.parse({ ...OFFER, trialStatus: "unknown" })
        .trialStatus,
    ).toBe("unknown");
    expect(
      landingOfferSchema.parse({ ...OFFER, trialStatus: "talvez" }).trialStatus,
    ).toBeUndefined();
    expect(landingOfferSchema.parse(OFFER).trialStatus).toBeUndefined();
  });

  it("Feature-074: link do teste vai ao cadastro de teste, sem dado na URL", () => {
    expect(trialStartUrl("https://leadforge.example")).toBe(
      "https://leadforge.example/testar?produto=erp_juridico",
    );
    expect(trialStartUrl(null)).toBeNull();
  });

  it("API antiga, sem trialDays, usa a promoção publicada", () => {
    expect(visibleTrialDays({ promotionDays: 7 })).toBe(7);
    expect(visibleTrialDays({ promotionDays: null })).toBeNull();
    expect(visibleTrialDays(null)).toBeNull();
  });
});

describe("readLeadforgeBase", () => {
  it("exige URL http(s) e tira a barra final", () => {
    expect(readLeadforgeBase(ENV)).toBe("https://lf.test");
    expect(readLeadforgeBase({})).toBeNull();
    expect(readLeadforgeBase({ LEADFORGE_BRIDGE_URL: "ftp://x" })).toBeNull();
    expect(
      readLeadforgeBase({ LEADFORGE_BRIDGE_URL: "javascript:1" }),
    ).toBeNull();
  });
});

describe("fetchLandingOffer", () => {
  beforeEach(() => resetOfferCache());

  it("sem a URL da LeadForge: indisponível (not_configured), sem chamar a rede", async () => {
    const f = vi.fn();
    expect(await fetchLandingOffer(f as never, {})).toEqual({
      status: "unavailable",
      reason: "not_configured",
    });
    expect(f).not.toHaveBeenCalled();
  });

  it("oferta válida: chama a rota pública certa, sem credencial", async () => {
    const f = vi.fn().mockResolvedValue(json(OFFER));

    const result = await fetchLandingOffer(f as never, ENV);

    expect(result.status).toBe("ok");
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://lf.test/api/public/saas/ofertas/erp_juridico");
    expect(JSON.stringify(init.headers)).not.toMatch(/secret|authorization/i);
  });

  it("404 indisponivel: not_published (nada de preço)", async () => {
    const f = vi.fn().mockResolvedValue(json({ indisponivel: true }, 404));
    expect(await fetchLandingOffer(f as never, ENV)).toEqual({
      status: "unavailable",
      reason: "not_published",
    });
  });

  it("falha de rede, 500 e JSON fora do formato: indisponível (error), sem lançar", async () => {
    for (const f of [
      vi.fn().mockRejectedValue(new Error("down")),
      vi.fn().mockResolvedValue(json({}, 500)),
      vi.fn().mockResolvedValue(json({ productKey: "leadforge_flow" })),
      vi.fn().mockResolvedValue(new Response("não é json", { status: 200 })),
    ]) {
      resetOfferCache();
      expect(await fetchLandingOffer(f as never, ENV)).toEqual({
        status: "unavailable",
        reason: "error",
      });
    }
  });

  it("guarda os dias publicados e descarta número fora de 1 a 90 sem derrubar o preço", () => {
    expect(
      landingOfferSchema.parse({ ...OFFER, promotionDays: 90 }).promotionDays,
    ).toBe(90);
    expect(
      landingOfferSchema.parse({ ...OFFER, promotionDays: 7 }).promotionDays,
    ).toBe(7);
    expect(landingOfferSchema.parse(OFFER).promotionDays).toBeNull();
    expect(
      landingOfferSchema.parse({ ...OFFER, promotionDays: 0 }).promotionDays,
    ).toBeNull();
    expect(
      landingOfferSchema.parse({ ...OFFER, promotionDays: 120 }).promotionDays,
    ).toBeNull();
    expect(
      landingOfferSchema.parse({ ...OFFER, promotionDays: "90" }).promotionDays,
    ).toBeNull();
  });

  it("recusa oferta de outro produto ou moeda", () => {
    expect(
      landingOfferSchema.safeParse({ ...OFFER, productKey: "leadforge_flow" })
        .success,
    ).toBe(false);
    expect(
      landingOfferSchema.safeParse({ ...OFFER, currency: "USD" }).success,
    ).toBe(false);
  });

  it("guarda o sucesso por 5 min e a falha por 30 s (a rota pública limita por IP)", async () => {
    const ok = vi.fn().mockResolvedValue(json(OFFER));
    await fetchLandingOffer(ok as never, ENV, 1_000);
    await fetchLandingOffer(ok as never, ENV, 200_000);
    expect(ok).toHaveBeenCalledTimes(1);
    await fetchLandingOffer(ok as never, ENV, 1_000 + 5 * 60_000 + 1);
    expect(ok).toHaveBeenCalledTimes(2);

    resetOfferCache();
    const bad = vi.fn().mockRejectedValue(new Error("down"));
    await fetchLandingOffer(bad as never, ENV, 1_000);
    await fetchLandingOffer(bad as never, ENV, 20_000);
    expect(bad).toHaveBeenCalledTimes(1);
    await fetchLandingOffer(bad as never, ENV, 1_000 + 31_000);
    expect(bad).toHaveBeenCalledTimes(2);
  });
});

describe("formatação e regras de preço", () => {
  it("formatBRL em reais", () => {
    expect(formatBRL(5990).replace(/\s/g, " ")).toBe("R$ 59,90");
    expect(formatBRL(210000).replace(/\s/g, " ")).toBe("R$ 2.100,00");
  });

  it("priceFor devolve o valor do ciclo (ou null)", () => {
    expect(priceFor(pkg(), "monthly")).toBe(18900);
    expect(priceFor(pkg(), "yearly")).toBe(210000);
    expect(priceFor(pkg({ yearlyCents: null }), "yearly")).toBeNull();
  });

  it("economia anual só com os dois valores e só quando existe de verdade", () => {
    // 18900 × 12 = 226800; anual 210000 → 16800 (7%)
    expect(annualSavings(pkg())).toEqual({ cents: 16800, percent: 7 });
    expect(annualSavings(pkg({ yearlyCents: null }))).toBeNull();
    expect(annualSavings(pkg({ monthlyCents: null }))).toBeNull();
    expect(annualSavings(pkg({ yearlyCents: 226800 }))).toBeNull();
    expect(annualSavings(pkg({ yearlyCents: 300000 }))).toBeNull();
  });

  it("limites do plano em texto, sem repetição", () => {
    expect(limitText({ label: "Armazenamento", unit: "GB", amount: 20 })).toBe(
      "20 GB de armazenamento",
    );
    expect(packageLimits(pkg())).toEqual([
      "5 usuários",
      "300 processos ativos",
      "20 GB de armazenamento",
    ]);
  });

  it("módulo incluído só se a oferta o traz e não é 'em breve'", () => {
    expect(hasModule(pkg(), "Processos")).toBe(true);
    expect(hasModule(pkg(), "Financeiro e honorários")).toBe(false);
    const planned = pkg({
      modules: [{ label: "Processos", write: true, planned: true, limits: [] }],
    });
    expect(hasModule(planned, "Processos")).toBe(false);
  });

  it("link de assinar passa por /assinar com plano e ciclo, NUNCA o preço", () => {
    const url = subscribeUrl("https://lf.test", "plus", "yearly")!;
    expect(url).toBe(
      "https://lf.test/assinar?produto=erp_juridico&plano=plus&ciclo=yearly",
    );
    expect(url).not.toMatch(/preco|price|valor|cents/i);
    expect(subscribeUrl(null, "plus", "monthly")).toBeNull();
  });

  it("os seis botões: Basic vai como plano=basic; Plus e Premium com o próprio código (033.B1/B2)", () => {
    const base = "https://lf.test/assinar?produto=erp_juridico";
    for (const cycle of ["monthly", "yearly"] as const) {
      expect(subscribeUrl("https://lf.test", "free", cycle)).toBe(
        `${base}&plano=basic&ciclo=${cycle}`,
      );
      expect(subscribeUrl("https://lf.test", "plus", cycle)).toBe(
        `${base}&plano=plus&ciclo=${cycle}`,
      );
      expect(subscribeUrl("https://lf.test", "premium", cycle)).toBe(
        `${base}&plano=premium&ciclo=${cycle}`,
      );
    }
  });
});

describe("limitText — singular (Feature-032.2)", () => {
  it("1 usuário e 1 processo ativo no singular; o resto no plural", () => {
    expect(limitText({ label: "Usuários", unit: null, amount: 1 })).toBe(
      "1 usuário",
    );
    expect(
      limitText({ label: "Processos ativos", unit: null, amount: 1 }),
    ).toBe("1 processo ativo");
    expect(limitText({ label: "Usuários", unit: null, amount: 5 })).toBe(
      "5 usuários",
    );
    expect(limitText({ label: "Armazenamento", unit: "GB", amount: 1 })).toBe(
      "1 GB de armazenamento",
    );
  });
});

describe("oferta vencida não faz o visitante esperar (Feature-046.9)", () => {
  it("serve a oferta boa na hora e atualiza em segundo plano", async () => {
    resetOfferCache();
    const ok = vi.fn().mockResolvedValue(json(OFFER));
    await fetchLandingOffer(ok as never, ENV, 1_000);
    // a 2ª ida à LeadForge fica pendurada: a página não pode esperar por ela
    let liberar: (r: Response) => void = () => {};
    const lenta = vi.fn(
      () => new Promise<Response>((resolve) => (liberar = resolve)),
    );
    const vencida = 1_000 + 5 * 60_000 + 1;
    const r = await fetchLandingOffer(lenta as never, ENV, vencida);
    expect(r.status).toBe("ok");
    expect(lenta).toHaveBeenCalledTimes(1);
    // várias visitas juntas não disparam várias idas
    await fetchLandingOffer(lenta as never, ENV, vencida + 10);
    expect(lenta).toHaveBeenCalledTimes(1);
    liberar(json(OFFER));
  });

  it("falha na atualização não troca a oferta boa por indisponível", async () => {
    resetOfferCache();
    await fetchLandingOffer(
      vi.fn().mockResolvedValue(json(OFFER)) as never,
      ENV,
      1_000,
    );
    const caiu = vi.fn().mockRejectedValue(new Error("down"));
    const vencida = 1_000 + 5 * 60_000 + 1;
    await fetchLandingOffer(caiu as never, ENV, vencida);
    await new Promise((r) => setTimeout(r, 0));
    const depois = await fetchLandingOffer(caiu as never, ENV, vencida + 5_000);
    expect(depois.status).toBe("ok");
  });
});

describe("publicações pela OAB (DJEN) × monitoramento avançado", () => {
  const sij = {
    label: "Publicações SIJ (tribunais)",
    write: true,
    planned: false,
    limits: [],
  };

  it("o DJEN acompanha Processos e não vira monitoramento avançado", () => {
    expect(includesDjenPublications(pkg())).toBe(true);
    expect(includesOabMonitoring(pkg())).toBe(false);
    expect(includesDjenPublications(pkg({ modules: [] }))).toBe(false);
  });

  it("texto igual com o campo explícito e com a oferta antiga", () => {
    const build = (over: Partial<LandingPackage>) =>
      landingOfferSchema.parse({
        ...OFFER,
        packages: [pkg({ code: "free", label: "Essencial" }), pkg(over)],
      });
    const expected =
      "Monitoramento jurídico avançado incluído no plano Plus. O Essencial já inclui publicações e intimações pela OAB (DJEN).";
    expect(oabAvailability(build({ oabMonitoring: true }))).toBe(expected);
    expect(oabAvailability(build({ modules: [...pkg().modules, sij] }))).toBe(
      expected,
    );
  });

  it("plano sem Processos não promete o DJEN; sem oferta, nada", () => {
    const offer = landingOfferSchema.parse({
      ...OFFER,
      packages: [
        pkg({ code: "free", label: "Essencial", modules: [] }),
        pkg({ oabMonitoring: true }),
      ],
    });
    expect(oabAvailability(offer)).toContain(
      "O Essencial não inclui esse recurso.",
    );
    expect(oabAvailability(null)).toBeNull();
  });
});
