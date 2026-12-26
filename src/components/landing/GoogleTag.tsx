"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import {
  buildGoogleTagScript,
  googleConsent,
  GTM_ID,
} from "@/lib/landing/google-tag";
import {
  META_CONSENT_EVENT,
  readDocumentConsent,
  type MarketingConsent,
} from "@/lib/landing/meta-consent";

/** Tag do Google, só na landing e só depois do aceite de marketing. */
export function GoogleTag({ initial }: { initial: MarketingConsent | null }) {
  const [consent, setConsent] = useState<MarketingConsent | null>(initial);

  useEffect(() => {
    setConsent(readDocumentConsent());
    const sync = () => setConsent(readDocumentConsent());
    window.addEventListener(META_CONSENT_EVENT, sync);
    return () => window.removeEventListener(META_CONSENT_EVENT, sync);
  }, []);

  // Mudou a decisão com a tag já carregada: o Google recebe a atualização.
  useEffect(() => {
    if (!consent) return;
    window.gtag?.("consent", "update", googleConsent(consent));
  }, [consent]);

  if (consent !== "granted") return null;

  return (
    <Script id="google-tag" strategy="afterInteractive">
      {buildGoogleTagScript(GTM_ID)}
    </Script>
  );
}

/**
 * Iframe do GTM para navegador sem JavaScript. Não entra na home em cache:
 * a decisão de cada visitante só existe no cookie do navegador.
 */
export function GoogleTagNoscript() {
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height={0}
        width={0}
        style={{ display: "none", visibility: "hidden" }}
        title="Google Tag Manager"
      />
    </noscript>
  );
}
