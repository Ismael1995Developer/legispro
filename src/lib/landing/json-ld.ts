import type { LandingOffer } from "./offer";
import { CANONICAL_SENTENCE, FAQ } from "@/components/landing/content";

/**
 * Dados estruturados da landing (schema.org), em um único bloco `@graph`:
 * `Organization`, `WebSite`, `SoftwareApplication` e `FAQPage` (o FAQ vem da
 * MESMA fonte do FAQ visível). `offers` só entra quando há oferta REAL
 * carregada da Gestão SaaS, com o preço mensal de cada plano que o publica;
 * sem oferta o bloco não afirma preço nenhum. Devolve o JSON já escapado para
 * ir dentro de um `<script>`.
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
      url: `${siteUrl}/#planos`,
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
        mainEntity: FAQ.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  };
  // `<`, `>` e `&` escapados: o texto nunca consegue fechar a tag <script>.
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}
