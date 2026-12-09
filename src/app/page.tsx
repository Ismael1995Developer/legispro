import type { Metadata } from "next";
import { env } from "@/config/env";
import { GoogleTag } from "@/components/landing/GoogleTag";
import { LandingConsent } from "@/components/landing/LandingConsent";
import { LandingDeferredLoader } from "@/components/landing/LandingDeferredLoader";
import {
  LandingBeforeAfter,
  LandingFaq,
  LandingFinalCta,
  LandingFooter,
  LandingHero,
  LandingMonitoring,
  LandingSupport,
  LandingTrust,
} from "@/components/landing/LandingSections";
import { LandingMobileBar } from "@/components/landing/LandingTrialCta";
import { CANONICAL_SENTENCE, SEO_TITLE } from "@/components/landing/content";
import { MetaPixelScript } from "@/components/landing/MetaPixel";
import { buildLandingJsonLd } from "@/lib/landing/json-ld";
import { readLeadforgeBase } from "@/lib/landing/offer";

// Planos e lista chegam no cliente (`/api/landing/oferta` e
// `/api/landing/lista-espera`). A página não lê cookie nem busca nada,
// então o build pode guardá-la e a Cloudflare reutiliza o mesmo HTML.
// O número precisa ser literal: o Next não aceita constante importada aqui.
// Tem de bater com PUBLIC_PAGE_REVALIDATE_SECONDS (300).
export const revalidate = 300;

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

export default function LandingPage() {
  const base = readLeadforgeBase();
  const jsonLd = buildLandingJsonLd(env.SITE_URL, null);

  return (
    <main id="main-content">
      <LandingConsent
        initial={null}
        privacyHref={base ? `${base}/politicas/privacidade` : null}
      />
      <MetaPixelScript initial={null} />
      <GoogleTag initial={null} />
      <script
        type="application/ld+json"
        // JSON-LD do produto, sem preço ao vivo e sem dado de visitante.
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <LandingHero />
      <LandingBeforeAfter />
      <LandingMonitoring />
      <LandingDeferredLoader />
      <LandingTrust />
      <LandingSupport />
      <LandingFaq />
      <LandingFinalCta />
      <LandingFooter legalBase={base} />
      <LandingMobileBar />
    </main>
  );
}
