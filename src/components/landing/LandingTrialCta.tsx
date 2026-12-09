"use client";

import { useEffect, useState } from "react";
import {
  CONTACT_EMAIL,
  FINAL_CTA,
  SUPPORT,
  trialCta,
  trialFaqAnswer,
  trialNote,
} from "./content";
import {
  META_CONSENT_EVENT,
  readDocumentConsent,
} from "@/lib/landing/meta-consent";
import { trackLandingInteraction } from "@/lib/landing/landing-events";
import {
  landingOfferSchema,
  trialAnnouncement,
  type TrialAnnouncement,
} from "@/lib/landing/offer";

let daysRequest: Promise<TrialAnnouncement> | null = null;

function publishedTrialState(): Promise<TrialAnnouncement> {
  daysRequest ??= fetch("/api/landing/oferta")
    .then((response) => response.json())
    .then((body: { result?: { status?: string; offer?: unknown } }) => {
      if (body.result?.status !== "ok") return "unknown";
      const parsed = landingOfferSchema.safeParse(body.result.offer);
      return parsed.success ? trialAnnouncement(parsed.data) : "unknown";
    })
    .catch(() => "unknown" as const);
  return daysRequest;
}

/**
 * O HTML nasce com "Ver planos". O número de dias só entra depois da oferta
 * publicada, para a página estática não afirmar um teste que não está nela.
 */
export function TrialCta({
  className,
  describedBy,
}: {
  className: string;
  describedBy?: string;
}) {
  const [label, setLabel] = useState<string>(FINAL_CTA.primary);

  useEffect(() => {
    let cancel = false;
    void publishedTrialState().then((state) => {
      if (cancel) return;
      const next = trialCta(typeof state === "number" ? state : null);
      if (next) setLabel(next);
    });
    return () => {
      cancel = true;
    };
  }, []);

  return (
    <a
      href="#planos"
      className={className}
      aria-describedby={describedBy}
      onClick={() => trackLandingInteraction("start_trial_click")}
    >
      <span aria-live="polite">{label}</span>
    </a>
  );
}

/** Nota que acompanha o botão. Só afirma dias depois que a oferta responde. */
export function LandingTrialNote({
  id,
  className,
}: {
  id?: string;
  className: string;
}) {
  const [text, setText] = useState(trialNote("unknown"));

  useEffect(() => {
    let cancel = false;
    void publishedTrialState().then((state) => {
      if (!cancel) setText(trialNote(state));
    });
    return () => {
      cancel = true;
    };
  }, []);

  return (
    <p id={id} className={className}>
      {text}
    </p>
  );
}

/** Resposta da FAQ do teste. O HTML nasce sem um número inventado. */
export function LandingTrialFaqAnswer() {
  const [text, setText] = useState(trialFaqAnswer("unknown"));

  useEffect(() => {
    let cancel = false;
    void publishedTrialState().then((state) => {
      if (!cancel) setText(trialFaqAnswer(state));
    });
    return () => {
      cancel = true;
    };
  }, []);

  return <>{text}</>;
}

/**
 * Barra estreita, só no telemóvel, depois da rolagem e da decisão de cookies.
 * Enquanto o aviso está na base da tela, esta barra não entra.
 */
export function LandingMobileBar() {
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
      <div className="h-16 sm:hidden" aria-hidden="true" />
      <div
        role="region"
        aria-label="Continuar para os planos"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-legis-navy px-3 py-2 sm:hidden"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <TrialCta className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-legis-gold px-3 text-sm text-legis-navy-dark" />
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/20 px-3 text-sm text-neutral-white"
          >
            {SUPPORT.human}
          </a>
        </div>
      </div>
    </>
  );
}
