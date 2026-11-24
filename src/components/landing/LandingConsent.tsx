"use client";

import { useEffect, useState } from "react";
import {
  readDocumentConsent,
  writeDocumentConsent,
  META_CONSENT_EVENT,
  type MarketingConsent,
} from "@/lib/landing/meta-consent";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-legis-gold-dark";

const CHOICE = `inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-legis-navy bg-neutral-white px-6 py-3 text-base text-legis-navy transition hover:bg-legis-canvas ${FOCUS}`;

/**
 * Banner só da landing. Aceitar e recusar têm o mesmo peso visual.
 * Sem decisão, o Pixel, o noscript e a atribuição ficam desligados.
 */
export function LandingConsent({
  initial,
}: {
  initial: MarketingConsent | null;
}) {
  const [consent, setConsent] = useState<MarketingConsent | null>(initial);

  useEffect(() => {
    const sync = () => setConsent(readDocumentConsent());
    window.addEventListener(META_CONSENT_EVENT, sync);
    return () => window.removeEventListener(META_CONSENT_EVENT, sync);
  }, []);

  if (consent === "denied") return null;

  if (consent === "granted") {
    return (
      <div className="fixed inset-x-0 bottom-0 z-40 px-4 py-3 sm:px-6">
        <button
          type="button"
          className={`mx-auto flex min-h-[48px] items-center justify-center rounded-xl border border-legis-navy/30 bg-neutral-white px-4 py-2 text-sm text-legis-ink shadow-lg ${FOCUS}`}
          onClick={() => writeDocumentConsent("denied")}
        >
          Revogar rastreamento de marketing
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Cookies de marketing"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-light bg-neutral-white px-4 py-4 shadow-lg sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base leading-relaxed text-legis-ink">
          Usamos cookies de marketing para medir a visita e o interesse em
          assinar. Sem essa escolha, nada é enviado à Meta nem ao Google.
        </p>
        <div className="flex gap-3 sm:w-72">
          <button
            type="button"
            className={CHOICE}
            onClick={() => writeDocumentConsent("granted")}
          >
            Aceitar
          </button>
          <button
            type="button"
            className={CHOICE}
            onClick={() => writeDocumentConsent("denied")}
          >
            Recusar
          </button>
        </div>
      </div>
    </section>
  );
}
