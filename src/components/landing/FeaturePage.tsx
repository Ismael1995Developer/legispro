import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { env } from "@/config/env";
import { buildFeatureJsonLd } from "@/lib/landing/json-ld";
import {
  oabAvailability,
  readLeadforgeBase,
  trialAnnouncement,
} from "@/lib/landing/offer";
import { fetchPageOffer } from "@/lib/landing/page-offer";
import { CampaignLink } from "./CampaignLink";
import type { FeaturePageContent } from "./feature-pages";
import { GoogleTag } from "./GoogleTag";
import { LandingAnchors } from "./LandingAnchors";
import { LandingConsent } from "./LandingConsent";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  FOCUS,
  H2,
  INNER,
  LandingFooter,
  LandingTopBar,
  SECTION,
} from "./LandingSections";
import {
  LandingMobileBar,
  LandingTrialBadge,
  LandingTrialNote,
  TrialCta,
} from "./LandingTrialCta";
import { LandingWhatsApp } from "./LandingWhatsApp";
import { MetaPixelScript } from "./MetaPixel";
import { WhatsAppDemoLink } from "./WhatsAppDemoLink";

/** Sem teste confirmado, o botão principal leva ao exemplo que mora na home. */
const EXAMPLE_HREF = "/#exemplo";

export function featureMetadata(page: FeaturePageContent): Metadata {
  const image = "/brand/og-legispro.png";
  return {
    title: { absolute: page.seoTitle },
    description: page.description,
    alternates: { canonical: page.path },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: "LegisPro",
      url: page.path,
      title: page.seoTitle,
      description: page.description,
      images: [{ url: image, width: 1200, height: 630, alt: page.h1 }],
    },
    twitter: {
      card: "summary_large_image",
      title: page.seoTitle,
      description: page.description,
      images: [image],
    },
  };
}

/** Página de entrada da busca. Tudo no HTML; só botões e cookies usam cliente. */
export async function FeaturePage({ page }: { page: FeaturePageContent }) {
  const base = readLeadforgeBase();
  const result = await fetchPageOffer();
  const offer = result.status === "ok" ? result.offer : null;
  const trial = trialAnnouncement(offer);
  const oab = page.showOab ? oabAvailability(offer) : null;

  const actions = (placement: string) => (
    <>
      <TrialCta
        initial={trial}
        base={base}
        exampleHref={EXAMPLE_HREF}
        placement={placement}
        className={`${BTN_PRIMARY} font-semibold`}
      />
      <WhatsAppDemoLink placement={placement} className={BTN_SECONDARY} />
    </>
  );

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
        dangerouslySetInnerHTML={{
          __html: buildFeatureJsonLd(env.SITE_URL, page),
        }}
      />

      <section
        aria-labelledby="pagina-titulo"
        className="land-hero bg-legis-navy-dark px-4 pb-14 pt-4 sm:px-6 sm:pb-20 sm:pt-6"
      >
        <div className={INNER}>
          <LandingTopBar home="/" />
          <div className="mt-6 max-w-3xl sm:mt-10">
            <p className="text-sm text-legis-mist">
              <CampaignLink
                href="/"
                className={`rounded underline underline-offset-4 hover:text-legis-gold-light ${FOCUS}`}
              >
                Início
              </CampaignLink>{" "}
              <span aria-hidden="true">/</span> {page.breadcrumb}
            </p>
            <h1
              id="pagina-titulo"
              className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-neutral-white [hyphens:manual] sm:text-5xl"
            >
              {page.h1}
            </h1>
            <LandingTrialBadge
              initial={trial}
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-legis-gold/50 bg-legis-gold/10 px-3 py-1 text-sm font-semibold text-legis-gold-light"
            />
            <p className="mt-4 text-lg leading-relaxed text-neutral-white/90">
              {page.lead}
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              {actions("feature_hero")}
            </div>
            {oab ? (
              <p className="mb-0 mt-4 text-sm leading-relaxed text-legis-mist">
                {oab}
              </p>
            ) : null}
            <LandingTrialNote
              initial={trial}
              className="mb-0 mt-3 text-xs leading-relaxed text-legis-mist/80"
            />
          </div>
        </div>
      </section>

      <section
        className={`${SECTION} bg-neutral-white`}
        aria-labelledby="problema-titulo"
      >
        <div className={INNER}>
          <h2 id="problema-titulo" className={`${H2} max-w-3xl text-legis-ink`}>
            {page.problem.title}
          </h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {page.problem.items.map((item) => (
              <li
                key={item}
                className="rounded-2xl border border-neutral-light bg-legis-canvas p-5 text-base leading-relaxed text-legis-navy"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        className={`${SECTION} bg-legis-canvas`}
        aria-labelledby="passos-titulo"
      >
        <div className={INNER}>
          <h2 id="passos-titulo" className={`${H2} text-legis-ink`}>
            {page.steps.title}
          </h2>
          <ol className="mt-10 grid gap-4 md:grid-cols-2">
            {page.steps.items.map((step, index) => (
              <li
                key={step.title}
                className="rounded-2xl border border-neutral-light bg-neutral-white p-6"
              >
                <span
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-legis-navy text-lg text-legis-gold-light"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-legis-ink">
                  {step.title}
                </h3>
                <p className="mb-0 text-base leading-relaxed text-legis-muted">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        className={`${SECTION} bg-neutral-white`}
        aria-labelledby="beneficios-titulo"
      >
        <div className={INNER}>
          <h2 id="beneficios-titulo" className={`${H2} text-legis-ink`}>
            {page.benefits.title}
          </h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {page.benefits.items.map((item) => (
              <li
                key={item.title}
                className="rounded-2xl border border-neutral-light bg-legis-canvas p-5"
              >
                <h3 className="flex items-start gap-2 text-base font-semibold text-legis-ink">
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-legis-green"
                    aria-hidden="true"
                  />
                  {item.title}
                </h3>
                <span className="mt-1.5 block text-base leading-relaxed text-legis-muted">
                  {item.text}
                </span>
              </li>
            ))}
          </ul>
          {page.notice ? (
            <p className="mb-0 mt-6 max-w-3xl text-sm leading-relaxed text-legis-muted">
              {page.notice}
            </p>
          ) : null}
        </div>
      </section>

      <section
        className={`${SECTION} bg-legis-canvas`}
        aria-labelledby="perguntas-titulo"
      >
        <div className={`${INNER} max-w-3xl`}>
          <h2 id="perguntas-titulo" className={`${H2} text-legis-ink`}>
            Perguntas frequentes
          </h2>
          {page.faq.map((item) => (
            <div key={item.q} className="mt-6">
              <h3 className="text-lg font-semibold text-legis-ink">{item.q}</h3>
              <p className="mb-0 text-base leading-relaxed text-legis-muted">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        className={`${SECTION} land-hero bg-legis-navy-dark text-center`}
        aria-labelledby="cta-final"
      >
        <div className="mx-auto max-w-3xl">
          <h2 id="cta-final" className={`${H2} text-neutral-white`}>
            Veja na prática, com a rotina do seu escritório.
          </h2>
          <div className="mt-8 flex flex-col items-center gap-3">
            {actions("feature_final")}
            <CampaignLink
              href="/#planos"
              className={`inline-flex min-h-11 items-center rounded px-3 text-sm text-legis-mist underline underline-offset-4 ${FOCUS}`}
            >
              Comparar planos e preços
            </CampaignLink>
          </div>
        </div>
      </section>

      <LandingFooter legalBase={base} home="/" />
      <LandingMobileBar trial={trial} base={base} exampleHref={EXAMPLE_HREF} />
      <LandingWhatsApp />
      <LandingAnchors />
    </main>
  );
}
