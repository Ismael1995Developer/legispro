"use client";

import { useEffect, useState } from "react";
import {
  FINAL_CTA,
  trialBadge,
  trialCta,
  trialFaqAnswer,
  trialNote,
  WHATSAPP,
} from "./content";
import { WhatsAppDemoLink } from "./WhatsAppDemoLink";
import { persistLandingAttribution } from "@/lib/landing/meta-attribution";
import { useCampaignHref } from "@/lib/landing/use-campaign-href";
import {
  META_CONSENT_EVENT,
  readDocumentConsent,
} from "@/lib/landing/meta-consent";
import { trackLandingInteraction } from "@/lib/landing/landing-events";
import { fetchOfferOnce } from "@/lib/landing/offer-client";
import {
  EXAMPLE_ANCHOR,
  landingOfferSchema,
  trialAnnouncement,
  trialStartUrl,
  type TrialAnnouncement,
} from "@/lib/landing/offer";

function publishedTrialState(): Promise<TrialAnnouncement> {
  return fetchOfferOnce().then((body) => {
    if (body.result?.status !== "ok") return "unknown";
    const parsed = landingOfferSchema.safeParse(body.result.offer);
    return parsed.success ? trialAnnouncement(parsed.data) : "unknown";
  });
}

/** Estado do teste: o que o servidor já sabia e, depois, o que a oferta responde. */
function usePublishedTrial(initial: TrialAnnouncement): TrialAnnouncement {
  const [state, setState] = useState<TrialAnnouncement>(initial);

  useEffect(() => {
    let cancel = false;
    void publishedTrialState().then((next) => {
      if (!cancel && next !== "unknown") setState(next);
    });
    return () => {
      cancel = true;
    };
  }, []);

  return state;
}

/**
 * Destino e texto do botão principal (Feature-074). Só com dias confirmados
 * pela LeadForge e a base configurada o botão leva ao cadastro de teste; fora
 * disso, à demonstração. "Planos" e "Assinar" seguem no menu e nos planos.
 * Puro.
 */
export function trialCtaTarget(
  state: TrialAnnouncement,
  base: string | null,
): { href: string; label: string; trial: boolean } {
  const days = typeof state === "number" ? state : null;
  const label = trialCta(days);
  const href = trialStartUrl(base);
  if (label && href) return { href, label, trial: true };
  return { href: `#${EXAMPLE_ANCHOR}`, label: FINAL_CTA.example, trial: false };
}

/**
 * Com dias publicados, "Testar grátis sem cartão" leva ao cadastro de teste
 * da LeadForge; os dias ficam no selo e na nota. Sem teste confirmado, "Ver exemplo de
 * publicação". "Assinar" continua nos planos.
 */
export function TrialCta({
  className,
  describedBy,
  placement,
  exampleHref,
  initial = "unknown",
  base = null,
}: {
  className: string;
  /** Onde o botão está, para o relatório do funil. */
  placement: string;
  /** Destino sem teste confirmado, fora da home. */
  exampleHref?: string;
  describedBy?: string;
  initial?: TrialAnnouncement;
  /** Base da LeadForge; nula = não configurada. */
  base?: string | null;
}) {
  const target = trialCtaTarget(usePublishedTrial(initial), base);
  const trialHref = useCampaignHref(target.trial ? target.href : null);

  return (
    <a
      href={trialHref ?? exampleHref ?? target.href}
      className={className}
      aria-describedby={describedBy}
      onClick={() => {
        if (target.trial) persistLandingAttribution();
        trackLandingInteraction(
          target.trial ? "start_trial_click" : "landing_example_click",
          { placement },
        );
      }}
    >
      <span aria-live="polite">{target.label}</span>
    </a>
  );
}

/** Nota que acompanha o botão. Só afirma dias que a oferta publicou. */
export function LandingTrialNote({
  id,
  className,
  initial = "unknown",
}: {
  id?: string;
  className: string;
  initial?: TrialAnnouncement;
}) {
  const state = usePublishedTrial(initial);
  return (
    <p id={id} className={className}>
      {trialNote(state)}
    </p>
  );
}

/** Selo do hero. Some quando o teste está desligado ou ainda desconhecido. */
export function LandingTrialBadge({
  className,
  initial = "unknown",
}: {
  className: string;
  initial?: TrialAnnouncement;
}) {
  const state = usePublishedTrial(initial);
  const text = trialBadge(typeof state === "number" ? state : null);
  if (!text) return null;
  return <p className={className}>{text}</p>;
}

/** Resposta da FAQ do teste, no mesmo critério da nota. */
export function LandingTrialFaqAnswer({
  initial = "unknown",
}: {
  initial?: TrialAnnouncement;
}) {
  return <>{trialFaqAnswer(usePublishedTrial(initial))}</>;
}

/**
 * Barra estreita, só no telemóvel, depois da rolagem e da decisão de cookies.
 * Enquanto o aviso está na base da tela, esta barra não entra.
 */
export function LandingMobileBar({
  trial = "unknown",
  base = null,
  exampleHref,
}: {
  trial?: TrialAnnouncement;
  base?: string | null;
  exampleHref?: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => {
      const narrow = window.matchMedia("(max-width: 639px)").matches;
      const decided = readDocumentConsent() !== null;
      setVisible(narrow && decided && window.scrollY > 520);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener(META_CONSENT_EVENT, update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener(META_CONSENT_EVENT, update);
    };
  }, []);

  if (!visible) return null;

  return (
    <>
      <div className="h-16 bg-legis-navy-dark sm:hidden" aria-hidden="true" />
      <div
        role="region"
        aria-label="Testar ou agendar demonstração"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-legis-navy px-3 py-2 sm:hidden"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <TrialCta
            initial={trial}
            base={base}
            exampleHref={exampleHref}
            placement="mobile_bar"
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-legis-gold px-3 text-center text-sm leading-tight text-legis-navy-dark"
          />
          <WhatsAppDemoLink
            placement="mobile_bar"
            label={WHATSAPP.demoShort}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-white/20 px-3 text-center text-sm leading-tight text-neutral-white"
          />
        </div>
      </div>
    </>
  );
}
