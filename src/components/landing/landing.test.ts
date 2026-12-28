import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string }) =>
    createElement("img", { src: props.src, alt: props.alt }),
}));

import { buildLandingJsonLd } from "@/lib/landing/json-ld";
import type { LandingOffer, LandingPackage } from "@/lib/landing/offer";
import { LandingPlans } from "./LandingPlans";
import {
  LandingAddons,
  LandingAudience,
  LandingBeforeAfter,
  LandingServices,
  LandingBento,
  LandingFaq,
  LandingFinalCta,
  LandingObjections,
  LandingTrust,
  LandingWaitlist,
  LandingFooter,
  LandingHero,
  LandingMonitoring,
  LandingShowcase,
  LandingSteps,
} from "./LandingSections";
import ModuleShowcase from "./ModuleShowcase";
import { LandingTestimonials } from "./LandingTestimonials";
import {
  COMPANY,
  MODULES,
  STEPS,
  trialBadge,
  trialCta,
  trialNote,
  whatsappDemoUrl,
  whatsappUrl,
} from "./content";

const BASE = "https://lf.test";

const modules = (users: number, processes: number, gb: number) => [
  {
    label: "Essencial",
    write: true,
    planned: false,
    limits: [{ label: "Usuários", unit: null, amount: users }],
  },
  {
    label: "Processos",
    write: true,
    planned: false,
    limits: [{ label: "Processos ativos", unit: null, amount: processes }],
  },
  {
    label: "Documentos",
    write: true,
    planned: false,
    limits: [{ label: "Armazenamento", unit: "GB", amount: gb }],
  },
];

const pkg = (over: Partial<LandingPackage>): LandingPackage => ({
  code: "plus",
  label: "Plus",
  monthlyCents: 18900,
  yearlyCents: 210000,
  modules: modules(5, 300, 20),
  ...over,
});

const OFFER: LandingOffer = {
  productKey: "erp_juridico",
  versionNumber: 4,
  currency: "BRL",
  packages: [
    pkg({
      code: "free",
      label: "Basic",
      monthlyCents: 5990,
      yearlyCents: 65900,
      modules: modules(1, 30, 2),
    }),
    pkg({}),
    pkg({
      code: "premium",
      label: "Premium",
      monthlyCents: 38900,
      yearlyCents: 445900,
      modules: modules(10, 2000, 300),
    }),
  ],
  addons: [],
  services: [],
  promotionDays: null,
};

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(el).replace(/\s+/g, " ");

const plans = (
  result: Parameters<typeof LandingPlans>[0]["result"],
  base: string | null = BASE,
) => html(createElement(LandingPlans, { result, base }));

describe("Texto do teste gratuito", () => {
  it("usa o número da oferta e não inventa 7 nem cartão", () => {
    expect(trialCta(7)).toBe("Testar grátis sem cartão");
    expect(trialCta(90)).toBe("Testar grátis sem cartão");
    expect(trialCta(1)).toBe("Testar grátis sem cartão");
    expect(trialCta(null)).toBeNull();
    expect(trialCta(0)).toBeNull();
    expect(trialCta(120)).toBeNull();
  });

  it("a nota segue o interruptor: desligado não anuncia, ligado usa os dias", () => {
    expect(trialNote("off")).toMatch(/Não há período gratuito/);
    expect(trialNote("off")).not.toMatch(/grátis/i);
    expect(trialNote(12)).toContain("12 dias grátis");
    expect(trialNote("unknown")).not.toMatch(/grátis/i);
  });
});

describe("Planos (Feature-032.2)", () => {
  it("mostra os 3 planos da oferta, com preço, limites e link de assinatura com plano e ciclo", () => {
    const out = plans({ status: "ok", offer: OFFER });

    for (const nome of ["Basic", "Plus", "Premium"])
      expect(out).toContain(nome);
    expect(out).toContain("R$ 59,90");
    expect(out).toContain("R$ 189,00");
    expect(out).toContain("R$ 389,00");
    expect(out).toContain("30 processos ativos");
    expect(out).toContain("2.000 processos ativos");
    expect(out).toContain("300 GB de armazenamento");
    expect(out).toContain("Assinar Plus");
    expect(out).toContain(
      "https://lf.test/assinar?produto=erp_juridico&amp;plano=plus&amp;ciclo=monthly",
    );
  });

  it("o preço da página é o da oferta: mudar o valor na oferta muda a página", () => {
    const cara: LandingOffer = {
      ...OFFER,
      packages: OFFER.packages.map((p) =>
        p.code === "plus" ? { ...p, monthlyCents: 24900 } : p,
      ),
    };
    const out = plans({ status: "ok", offer: cara });
    expect(out).toContain("R$ 249,00");
    expect(out).not.toContain("R$ 189,00");
  });

  it("o link de assinar nunca leva o preço", () => {
    const out = plans({ status: "ok", offer: OFFER });
    const hrefs = [...out.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    for (const h of hrefs)
      expect(h).not.toMatch(/18900|189|price|preco|valor/i);
  });

  it("com o teste ligado, a nota usa os dias da oferta; desligado, não anuncia", () => {
    const ligado = plans({
      status: "ok",
      offer: { ...OFFER, trialDays: 12, promotionDays: 30 },
    });
    expect(ligado).toContain("12 dias grátis");
    expect(ligado).not.toContain("30 dias");

    const desligado = plans({
      status: "ok",
      offer: { ...OFFER, trialDays: 0, promotionDays: 30 },
    });
    expect(desligado).toContain("Não há período gratuito");
    expect(desligado).not.toMatch(/grátis/i);
  });

  it("destaca o Plus e não inventa promoção", () => {
    const out = plans({ status: "ok", offer: OFFER });
    expect(out).toContain("Em destaque");
    expect(out).not.toMatch(/%\s*off|desconto de|promoção|grátis/i);
  });

  it("sem oferta (erro ou não publicada): mensagem clara, retry, e NENHUM preço nem botão de assinar", () => {
    for (const reason of [
      "error",
      "not_published",
      "not_configured",
    ] as const) {
      const out = plans({ status: "unavailable", reason });
      expect(out).toContain("Tentar novamente");
      expect(out).not.toMatch(/R\$/);
      expect(out).not.toContain("Assinar");
      expect(out).not.toContain("/assinar");
    }
    expect(plans({ status: "unavailable", reason: "not_published" })).toContain(
      "ainda não foram publicados",
    );
  });

  it("a comparação mostra os limites publicados de cada plano", () => {
    const out = plans({ status: "ok", offer: OFFER });
    const table = out.slice(out.indexOf("<table"));
    expect(table).toContain("Usuários");
    expect(table).toContain(">1<");
    expect(table).toContain(">5<");
    expect(table).toContain("20 GB");
    expect(table).toContain("2 GB");
  });

  it("plano sem preço publicado não tem botão de contratar", () => {
    const sem: LandingOffer = {
      ...OFFER,
      packages: OFFER.packages.map((p) =>
        p.code === "free" ? { ...p, monthlyCents: null, yearlyCents: null } : p,
      ),
    };
    const out = plans({ status: "ok", offer: sem });
    expect(out).toContain("Valor não publicado");
    expect(out).toContain("Contratação indisponível");
    expect(out).not.toContain("Assinar Basic");
  });

  it("sem a base da LeadForge o plano aparece, mas não há link de contratação", () => {
    const out = plans({ status: "ok", offer: OFFER }, null);
    expect(out).toContain("R$ 189,00");
    expect(out).not.toContain("/assinar");
    expect(out).toContain("Contratação indisponível");
  });

  it("Feature-074.9: sem indicação explícita, Processos não vira monitoramento", () => {
    const out = plans({ status: "ok", offer: OFFER });
    expect(out).not.toContain("Monitoramento jurídico avançado");
  });

  it("LeadForge antiga: o módulo do fornecedor publicado conta, sem a marca", () => {
    const sij = {
      label: "Publicações SIJ (tribunais)",
      write: true,
      planned: false,
      limits: [],
    };
    const legado: LandingOffer = {
      ...OFFER,
      packages: OFFER.packages.map((p) =>
        p.code === "free" ? p : { ...p, modules: [...p.modules, sij] },
      ),
    };
    const out = plans({ status: "ok", offer: legado });
    expect(out).not.toContain("SIJ");
    expect(out.match(/Monitoramento jurídico avançado/g)).toHaveLength(4);
  });

  it("monitoramento pela OAB fica fora do Essencial e não usa a sigla SIJ", () => {
    const explicito: LandingOffer = {
      ...OFFER,
      packages: OFFER.packages.map((p) => ({
        ...p,
        oabMonitoring: p.code !== "free",
      })),
    };
    const out = plans({ status: "ok", offer: explicito });
    expect(out).not.toContain("SIJ");
    // Frase de abertura + 2 cartões (Plus e Premium) + 1 linha na comparação.
    expect(out.match(/Monitoramento jurídico avançado/g)).toHaveLength(4);
    const basic = out.slice(out.indexOf("<h3"), out.indexOf("Assinar Basic"));
    expect(basic).not.toContain("Monitoramento jurídico avançado");
    expect(basic).toContain(
      "Publicações e intimações pela OAB (DJEN), incluídas",
    );
  });

  it("DJEN aparece em todo plano com Processos e some sem o módulo", () => {
    const out = plans({ status: "ok", offer: OFFER });
    expect(out.match(/pela OAB \(DJEN\), incluídas/g)).toHaveLength(3);
    const semProcessos: LandingOffer = {
      ...OFFER,
      packages: OFFER.packages.map((p) => ({
        ...p,
        modules: p.modules.filter((m) => m.label !== "Processos"),
      })),
    };
    expect(plans({ status: "ok", offer: semProcessos })).not.toContain("DJEN");
  });
});

describe("Monitoramento pela OAB sem surpresa", () => {
  const offer: LandingOffer = {
    ...OFFER,
    packages: OFFER.packages.map((p) => ({
      ...p,
      oabMonitoring: p.code !== "free",
    })),
    addons: [
      {
        key: "oab_adicional",
        label: "OAB Adicional",
        summary: "+1 OAB",
        packages: ["free", "plus", "premium"],
        monthlyCents: 3100,
        yearlyCents: null,
        onSale: true,
      },
    ],
  };

  it("hero e planos separam o avançado, o DJEN incluso e o preço da OAB adicional", () => {
    const hero = html(createElement(LandingHero, { offer }));
    const out = plans({ status: "ok", offer });
    for (const text of [hero, out]) {
      expect(text).toContain("incluído nos planos Plus e Premium.");
      expect(text).toContain(
        "O Basic já inclui publicações e intimações pela OAB (DJEN).",
      );
      expect(text).toMatch(/OAB Adicional: R\$\s31,00\/mês\./);
    }
    const basic = out.slice(0, out.indexOf("Assinar Basic"));
    expect(basic).toMatch(/OAB Adicional: opcional, R\$\s31,00\/mês/);
    // O extra soma OAB no DJEN: nunca é vendido como monitoramento avançado.
    expect(out).not.toContain("Opcional<");
  });

  it("adicional fora de venda ou sem oferta não vira promessa", () => {
    const semExtra = {
      ...offer,
      addons: [{ ...offer.addons[0]!, onSale: false }],
    };
    const hero = html(createElement(LandingHero, { offer: semExtra }));
    expect(hero).toContain("O Basic já inclui publicações e intimações");
    expect(hero).not.toContain("OAB Adicional");
    expect(html(createElement(LandingHero, { offer: null }))).not.toContain(
      "incluído n",
    );
  });
});

describe("Recursos adicionais", () => {
  it("Feature-074.9: extra fora de venda não aparece", () => {
    const out = html(
      createElement(LandingAddons, {
        offer: {
          ...OFFER,
          addons: [
            {
              key: "oab_monitoramento",
              label: "OAB no monitoramento",
              summary: null,
              packages: ["plus"],
              monthlyCents: 4900,
              yearlyCents: null,
              onSale: false,
            },
          ],
        },
      }),
    );
    expect(out).not.toContain("OAB no monitoramento");
  });

  it("com extras publicados mostra nome e preço da oferta", () => {
    const out = html(
      createElement(LandingAddons, {
        offer: {
          ...OFFER,
          addons: [
            {
              key: "usuario_extra",
              label: "Usuário extra",
              summary: "+1 usuários",
              packages: ["plus"],
              monthlyCents: 2900,
              yearlyCents: null,
            },
          ],
        },
      }),
    );
    expect(out).toContain("Usuário extra");
    expect(out).toContain("R$ 29,00");
  });

  it("quantidade que contradiz o nome do extra não aparece", () => {
    const out = html(
      createElement(LandingAddons, {
        offer: {
          ...OFFER,
          addons: [
            {
              key: "processos_extra_monitoramento",
              label: "Processos Extra Monitoramento",
              summary: "+50 Usuários",
              packages: ["plus"],
              monthlyCents: 1990,
              yearlyCents: null,
            },
            {
              key: "armazenamento_10_gb",
              label: "Armazenamento 10 GB",
              summary: "+10 GB de armazenamento",
              packages: ["plus"],
              monthlyCents: 1490,
              yearlyCents: null,
            },
          ],
        },
      }),
    );
    expect(out).toContain("Processos Extra Monitoramento");
    expect(out).not.toContain("+50 Usuários");
    expect(out).toContain("+10 GB de armazenamento");
  });

  it("sem extras publicados fica só o conceito, sem preço", () => {
    const out = html(createElement(LandingAddons, { offer: null }));
    expect(out).toContain("Usuários adicionais");
    expect(out).not.toMatch(/R\$/);
  });
});

describe("Serviços de implantação", () => {
  it("mostra o nome do serviço da oferta, sem preço; sem serviço, a seção some", () => {
    const out = html(
      createElement(LandingServices, {
        offer: {
          ...OFFER,
          services: [
            {
              key: "treino",
              label: "Treinamento individual",
              amountCents: 9900,
            },
          ],
        },
      }),
    );
    expect(out).toContain("Treinamento individual");
    expect(out).not.toMatch(/R\$/);
    expect(html(createElement(LandingServices, { offer: OFFER }))).toBe("");
    expect(html(createElement(LandingServices, { offer: null }))).toBe("");
  });
});

describe("Teste no hero e WhatsApp", () => {
  it("o hero anuncia só os dias publicados", () => {
    const com = html(
      createElement(LandingHero, {
        trial: 10,
        base: "https://leadforge.example",
      }),
    );
    expect(com).toContain("10 dias grátis para testar");
    expect(com).toContain("Testar grátis sem cartão");
    expect(com).toContain("Agendar demonstração rápida (15 min) no WhatsApp");
    // Feature-074: vai ao cadastro de teste da LeadForge, não aos planos.
    expect(com).toContain(
      'href="https://leadforge.example/testar?produto=erp_juridico"',
    );
    const sem = html(
      createElement(LandingHero, {
        trial: "off",
        base: "https://leadforge.example",
      }),
    );
    expect(sem).not.toMatch(/grátis/i);
    expect(sem).toContain("Ver exemplo de publicação");
    expect(sem).toContain('href="#exemplo"');
    // Estado desconhecido também não promete teste.
    const incerto = html(
      createElement(LandingHero, {
        trial: "unknown",
        base: "https://leadforge.example",
      }),
    );
    expect(incerto).not.toContain("/testar");
    expect(incerto).toContain("Ver exemplo de publicação");
    // Sem LeadForge configurada não há cadastro de teste a abrir.
    const semBase = html(createElement(LandingHero, { trial: 10 }));
    expect(semBase).not.toContain("/testar");
    expect(semBase).toContain("Ver exemplo de publicação");
    expect(trialBadge(0)).toBeNull();
    expect(trialBadge(1)).toBe("1 dia grátis para testar");
  });

  it("o link do WhatsApp vai para o número comercial com a mensagem fixa", () => {
    const url = new URL(whatsappUrl());
    expect(url.origin).toBe("https://wa.me");
    expect(url.pathname).toBe("/5554994480488");
    expect(url.searchParams.get("text")).toContain("LegisPro");
    const demo = new URL(whatsappDemoUrl());
    expect(demo.pathname).toBe(url.pathname);
    expect(demo.searchParams.get("text")).toMatch(/demonstração.*15 minutos/);
  });
});

describe("Página inteira: marca, navegação e promessas", () => {
  const page = html(
    createElement("div", null, [
      createElement(LandingHero, { key: 1 }),
      createElement(LandingMonitoring, { key: 2 }),
      createElement(LandingShowcase, { key: 3 }),
      createElement(ModuleShowcase, { key: 13 }),
      createElement(LandingBento, { key: 4 }),
      createElement(LandingBeforeAfter, { key: 5 }),
      createElement(LandingSteps, { key: 6 }),
      createElement(LandingPlans, {
        key: 7,
        result: { status: "ok", offer: OFFER },
        base: BASE,
      }),
      createElement(LandingAddons, { key: 8, offer: OFFER }),
      createElement(LandingAudience, { key: 16 }),
      createElement(LandingServices, {
        key: 17,
        offer: {
          ...OFFER,
          services: [{ key: "imp", label: "Importação", amountCents: 7900 }],
        },
      }),
      createElement(LandingWaitlist, {
        key: 10,
        list: {
          purpose: "Avisar promoções e dias grátis.",
          consentText: "Autorizo o contato sobre a lista de espera.",
          consentVersion: 1,
          open: true,
        },
      }),
      createElement(LandingTrust, { key: 11 }),
      createElement(LandingObjections, { key: 12 }),
      createElement(LandingFaq, { key: 14 }),
      createElement(LandingFinalCta, { key: 15 }),
      createElement(LandingFooter, { key: 12, legalBase: BASE }),
    ]),
  );

  it("não tem navbar nem a marca LeadForge no conteúdo visível", () => {
    expect(page).not.toMatch(/<nav[\s>]/);
    expect(page).not.toMatch(/<footer[\s>]/); // o CSS global herdado força cor no rodapé
    // idem <header>: regra global o deixa branco, fixo no topo e com sombra
    expect(page).not.toMatch(/<header[\s>]/);
    const visivel = page.replace(/<[^>]+>/g, " ");
    // A empresa desenvolvedora pode aparecer. A página não vira site da agência.
    const semEmpresa = visivel.replace(/LeadForge Digital/g, "");
    expect(semEmpresa).not.toMatch(/leadforge/i);
  });

  it("tem um único h1 com a promessa e a marca LegisPro", () => {
    expect(page.match(/<h1/g)).toHaveLength(1);
    expect(page).toContain("Menos cadastros");
    expect(page).toContain('alt="LegisPro"');
  });

  it("os botões do hero rolam até as seções que existem", () => {
    expect(page).toContain('href="#planos"');
    expect(page).toContain('id="planos"');
    expect(page).toContain('id="em-funcionamento"');
    // Feature-074: "Ver exemplo de publicação" aponta para a demonstração.
    expect(page).toContain('id="exemplo"');
  });

  it("não usa a frase antiga de espaço e o CTA final, sem teste, vai ao exemplo", () => {
    expect(page).not.toContain("Cada escritório no seu espaço");
    const cta = html(createElement(LandingFinalCta));
    expect(cta).toContain("Ver exemplo de publicação");
    expect(cta).toContain('href="#exemplo"');
    expect(cta).not.toContain("mailto:");
    expect(cta).not.toContain("Conhecer os planos");
  });

  it("a demonstração imita o painel: sidebar com os módulos e telas de exemplo", () => {
    expect(page).toContain('role="tablist"');
    expect(page).toContain("Painel de gestão");
    expect(page.match(/role="tabpanel"/g)).toHaveLength(10);
  });

  it("lista fechada ou ausente não ocupa a página", () => {
    expect(html(createElement(LandingWaitlist, { list: null }))).toBe("");
    expect(
      html(
        createElement(LandingWaitlist, {
          list: {
            purpose: "Avisar promoções e dias grátis.",
            consentText: "Autorizo o contato sobre a lista de espera.",
            consentVersion: 1,
            open: false,
          },
        }),
      ),
    ).toBe("");
  });

  it("lista de espera em duas colunas, com nome, e-mail e Instagram", () => {
    expect(page).toContain('id="lista-espera"');
    expect(page).toContain("lg:grid-cols-2");
    expect(page).toContain("Cadastre-se na lista de espera");
    expect(page).toContain('id="wl-nome"');
    expect(page).toContain('id="wl-email"');
    expect(page).toContain('id="wl-instagram"');
    expect(page).toContain("Perguntas frequentes");
    expect(page).toContain('id="atendimento"');
    expect(page).toContain("Compare os planos");
  });

  it("não expõe linguagem interna nem defensiva", () => {
    const visivel = page.replace(/<[^>]+>/g, " ");
    expect(visivel).not.toMatch(
      /servidor|gest[aã]o de planos|oferta publicada|nesta oferta|ligad[oa] agora na oferta|[Ee]sta página não|declara certifica/,
    );
  });

  it("módulos e passos vão no HTML do servidor", () => {
    const servidor = html(
      createElement("div", null, [
        createElement(LandingShowcase, { key: 1 }),
        createElement(LandingBento, { key: 2 }),
        createElement(LandingSteps, { key: 3 }),
      ]),
    );
    for (const item of MODULES) {
      expect(servidor).toContain(item.text);
      expect(servidor).toContain(item.points[0]);
    }
    for (const step of STEPS.items) expect(servidor).toContain(step.title);
  });

  it("depoimento só existe quando cadastrado; CNPJ só quando preenchido", () => {
    expect(html(createElement(LandingTestimonials))).toBe("");
    if (COMPANY.cnpj === null) expect(page).not.toMatch(/CNPJ/);
    else expect(COMPANY.cnpj).toMatch(/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/);
  });

  it("não promete o que o produto não faz", () => {
    const visivel = page.replace(/<[^>]+>/g, " ");
    expect(visivel).not.toMatch(/tempo real/i);
    expect(visivel).not.toMatch(/todos os tribunais/i);
    expect(visivel).not.toMatch(/rudu/i);
    expect(visivel).not.toMatch(/contagem autom[aá]tica/i);
    expect(visivel).not.toMatch(/\b100%\b/);
    expect(visivel).not.toMatch(/sem cart[aã]o/i);
    expect(visivel).not.toMatch(/cobran[cç]a autom[aá]tica/i);
    expect(visivel).not.toMatch(/7 dias gr[aá]tis/i);
    // O aviso de responsabilidade do advogado está na seção de monitoramento.
    expect(visivel).toContain("O advogado continua responsável");
    // Uma nota discreta por prévia, sem o aviso repetido de dados fictícios.
    expect(visivel.match(/Tela ilustrativa/g)).toHaveLength(2);
    expect(visivel).not.toMatch(/fict[ií]ci/i);
  });

  it("login para quem já é cliente, rodapé com Termos e Privacidade", () => {
    expect(page).toContain('href="/painel/login"');
    expect(page).toContain("Termos de Uso");
    expect(page).toContain("Política de Privacidade");
    expect(page).toContain("https://lf.test/politicas/termos");
  });

  it("sem a base da LeadForge o rodapé não mostra link legal quebrado", () => {
    const out = html(createElement(LandingFooter, { legalBase: null }));
    expect(out).not.toContain("Termos");
    expect(out).toContain("LegisPro");
  });
});

describe("JSON-LD", () => {
  it("sem oferta não afirma preço", () => {
    const json = buildLandingJsonLd("https://x.test", null);
    const software = JSON.parse(json)["@graph"].find(
      (n: { "@type": string }) => n["@type"] === "SoftwareApplication",
    );
    expect(software).not.toHaveProperty("offers");
  });

  it("com oferta usa o valor mensal real de cada plano e não deixa fechar o script", () => {
    const json = buildLandingJsonLd("https://x.test", OFFER);
    const data = JSON.parse(json)["@graph"].find(
      (n: { "@type": string }) => n["@type"] === "SoftwareApplication",
    );
    expect(data.offers.map((o: { price: string }) => o.price)).toEqual([
      "59.90",
      "189.00",
      "389.00",
    ]);
    const hostil = buildLandingJsonLd("https://x.test</script><b>", null);
    expect(hostil).not.toContain("</script>");
  });
});
