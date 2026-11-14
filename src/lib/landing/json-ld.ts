import type { LandingOffer } from "./offer";

/**
 * Dados estruturados da landing (schema.org `SoftwareApplication`). `offers`
 * só entra quando há oferta REAL carregada da Gestão SaaS, com o preço mensal
 * de cada plano que o publica; sem oferta o bloco não afirma preço nenhum.
 * Devolve o JSON já escapado para ir dentro de um `<script>`.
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
    "@type": "SoftwareApplication",
    name: "LegisPro",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description:
      "Software de gestão jurídica para organizar processos, clientes, prazos, documentos e finanças.",
    url: siteUrl,
    ...(offers.length > 0 ? { offers } : {}),
  };
  // `<` escapado: o texto nunca consegue fechar a tag <script>.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
