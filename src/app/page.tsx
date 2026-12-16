import type { Metadata } from "next";
import { env } from "@/config/env";
import { GoogleTag } from "@/components/landing/GoogleTag";
import { LandingAnchors } from "@/components/landing/LandingAnchors";
import { LandingConsent } from "@/components/landing/LandingConsent";
import { LandingDeferredLoader } from "@/components/landing/LandingDeferredLoader";
import {
  LandingOfferSections,
  LandingWaitlistSlot,
} from "@/components/landing/LandingOfferSections";
import {
  LandingAudience,
  LandingBeforeAfter,
  LandingFaq,
  LandingFinalCta,
  LandingFooter,
  LandingHero,
  LandingMonitoring,
  LandingSupport,
  LandingTrust,
} from "@/components/landing/LandingSections";
import { LandingReveal } from "@/components/landing/LandingReveal";
import { LandingMobileBar } from "@/components/landing/LandingTrialCta";
import { LandingWhatsApp } from "@/components/landing/LandingWhatsApp";
import { CANONICAL_SENTENCE, SEO_TITLE } from "@/components/landing/content";
import { MetaPixelScript } from "@/components/landing/MetaPixel";
import { buildLandingJsonLd } from "@/lib/landing/json-ld";
import {
  fetchLandingOffer,
  readLeadforgeBase,
  trialAnnouncement,
} from "@/lib/landing/offer";

// A página não lê cookie: o HTML é o mesmo para todos e a Cloudflare reutiliza.
// Planos e extras entram no HTML com a oferta lida no servidor; a cada 5 min a
// página se refaz. O número precisa ser literal: o Next não aceita constante
// importada aqui. Tem de bater com PUBLIC_PAGE_REVALIDATE_SECONDS (300).
export const revalidate = 300;

// `cache: "no-store"` da busca tornaria a página dinâmica e sem cache.
const pageFetch: typeof fetch = (input, init) => {
  const { cache: _cache, ...rest } = init ?? {};
  return fetch(input, { ...rest, next: { revalidate: 300 } });
};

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
  const base = readLeadforgeBase();
  const result = await fetchLandingOffer(pageFetch);
  const offer = result.status === "ok" ? result.offer : null;
  const trial = trialAnnouncement(offer);
  const jsonLd = buildLandingJsonLd(env.SITE_URL, offer);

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
        // JSON-LD do produto com os preços da oferta publicada, sem dado de visitante.
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <LandingHero trial={trial} base={base} />
      <LandingBeforeAfter />
      <LandingAudience />
      <LandingMonitoring />
      <LandingDeferredLoader />
      <LandingOfferSections initial={result} base={base} />
      <LandingWaitlistSlot />
      <LandingTrust />
      <LandingSupport />
      <LandingFaq trial={trial} />
      <LandingFinalCta trial={trial} base={base} />
      <LandingFooter legalBase={base} />
      <LandingMobileBar trial={trial} base={base} />
      <LandingWhatsApp />
      <LandingAnchors />
      <LandingReveal />
    </main>
  );
}
