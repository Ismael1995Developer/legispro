import type { FeaturePageContent } from "@/components/landing/feature-pages";
import type { LandingOffer } from "./offer";
import { CANONICAL_SENTENCE, FAQ } from "@/components/landing/content";

/** `<`, `>` e `&` escapados: o texto nunca consegue fechar a tag <script>. */
function escapeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

function faqEntities(faq: readonly { q: string; a: string }[]) {
  return faq.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  }));
}

/** Dados estruturados de uma página de funcionalidade. Sem preço. */
export function buildFeatureJsonLd(
  siteUrl: string,
  page: FeaturePageContent,
): string {
  const url = `${siteUrl}${page.path}`;
  return escapeJsonLd({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: page.seoTitle,
        description: page.description,
        inLanguage: "pt-BR",
        isPartOf: { "@type": "WebSite", name: "LegisPro", url: siteUrl },
        about: {
          "@type": "SoftwareApplication",
          "@id": `${siteUrl}/#software`,
          name: "LegisPro",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          url: siteUrl,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: siteUrl },
          {
            "@type": "ListItem",
            position: 2,
            name: page.breadcrumb,
            item: url,
          },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        mainEntity: faqEntities(page.faq),
      },
    ],
  });
}

/**
 * Dados estruturados da landing (schema.org), em um único bloco `@graph`:
 * `Organization`, `WebSite` e `SoftwareApplication`. `offers` só entra quando
 * há oferta REAL carregada da Gestão SaaS, com o preço mensal de cada plano
 * que o publica; sem oferta o bloco não afirma preço nenhum. Devolve o JSON
 * já escapado para ir dentro de um `<script>`.
 */
export function buildLandingJsonLd(
  siteUrl: string,
  offer: LandingOffer | null,
): string {
  const offers = (offer?.packages ?? [])
    .filter((p) => p.monthlyCents !== null)
    .map((p) => ({
      "@type": "Offer",
      name: p.label,
      price: ((p.monthlyCents ?? 0) / 100).toFixed(2),
      priceCurrency: "BRL",
      url: `${siteUrl}/`,
    }));

  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: "LegisPro",
        url: siteUrl,
        // Feature-046.7: o logo de 640×480 (113 KB) no lugar do original de
        // 1,2 MB — o Google pede no mínimo 112×112.
        logo: `${siteUrl}/brand/logo.png`,
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        name: "LegisPro",
        url: siteUrl,
        inLanguage: "pt-BR",
        publisher: { "@id": `${siteUrl}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${siteUrl}/#software`,
        name: "LegisPro",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: CANONICAL_SENTENCE,
        url: siteUrl,
        publisher: { "@id": `${siteUrl}/#organization` },
        ...(offers.length > 0 ? { offers } : {}),
      },
      {
        "@type": "FAQPage",
        "@id": `${siteUrl}/#faq`,
        mainEntity: faqEntities(FAQ),
      },
    ],
  };
  return escapeJsonLd(data);
}
