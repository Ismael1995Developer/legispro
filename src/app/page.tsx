import type { Metadata } from "next";
import { env } from "@/config/env";
import {
  LandingAddons,
  LandingFaq,
  LandingFeatures,
  LandingFinalCta,
  LandingFooter,
  LandingHero,
  LandingMonitoring,
  LandingProblems,
  LandingSteps,
} from "@/components/landing/LandingSections";
import { CANONICAL_SENTENCE, SEO_TITLE } from "@/components/landing/content";
import {
  MetaPixelNoscript,
  MetaPixelScript,
} from "@/components/landing/MetaPixel";
import { LandingPlans } from "@/components/landing/LandingPlans";
import { fetchLandingOffer, readLeadforgeBase } from "@/lib/landing/offer";
import { buildLandingJsonLd } from "@/lib/landing/json-ld";

// Os planos vêm da Gestão SaaS a cada requisição (com cache curto em memória,
// ver `fetchLandingOffer`). Estática, a página gravaria no build o estado
// "indisponível" (sem a LeadForge configurada) e só mudaria depois do 1º acesso.
export const dynamic = "force-dynamic";

const TITLE = SEO_TITLE;
const DESCRIPTION = CANONICAL_SENTENCE;

/**
 * A raiz do domínio é a única página pública indexável; o painel e o login
 * continuam `noindex` (o layout raiz define `robots: index false`).
 */
export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "LegisPro",
    url: "/",
    title: TITLE,
    description: DESCRIPTION,
    images: [
      {
        url: "/brand/og-legispro.png",
        width: 1200,
        height: 630,
        alt: "LegisPro, software de gestão jurídica para advogados e escritórios",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/brand/og-legispro.png"],
  },
};

export default async function LandingPage() {
  const result = await fetchLandingOffer();
  const base = readLeadforgeBase();
  const offer = result.status === "ok" ? result.offer : null;
  const jsonLd = buildLandingJsonLd(env.SITE_URL, offer);

  return (
    <main id="main-content">
      <MetaPixelScript />
      <MetaPixelNoscript />
      <script
        type="application/ld+json"
        // JSON-LD próprio (dados do produto), nunca conteúdo de usuário.
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <LandingHero />
      <LandingProblems />
      <LandingFeatures />
      <LandingMonitoring />
      <LandingSteps />
      <LandingPlans result={result} base={base} />
      <LandingAddons offer={offer} />
      <LandingFaq />
      <LandingFinalCta />
      <LandingFooter legalBase={base} />
    </main>
  );
}
