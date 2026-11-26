"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import {
  buildLandingPixelScript,
  LEGISPRO_META_PIXEL_ID,
  META_CONSENT_EVENT,
  readDocumentConsent,
  type MarketingConsent,
} from "@/lib/landing/meta-consent";

/** Snippet do Pixel, só depois do aceite. PageView uma vez por aba. */
export function MetaPixelScript({
  initial,
}: {
  initial: MarketingConsent | null;
}) {
  const [consent, setConsent] = useState<MarketingConsent | null>(initial);

  useEffect(() => {
    setConsent(readDocumentConsent());
    const sync = () => setConsent(readDocumentConsent());
    window.addEventListener(META_CONSENT_EVENT, sync);
    return () => window.removeEventListener(META_CONSENT_EVENT, sync);
  }, []);

  useEffect(() => {
    if (consent === "granted" || typeof window.fbq !== "function") return;
    window.fbq("consent", "revoke");
  }, [consent]);

  if (consent !== "granted") return null;

  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {buildLandingPixelScript(LEGISPRO_META_PIXEL_ID)}
    </Script>
  );
}

/**
 * Beacon para navegador sem JavaScript. Não entra na home: o HTML em cache
 * é compartilhado e não pode disparar o pixel de quem aceitou.
 */
export function MetaPixelNoscript() {
  return (
    <noscript>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        height={1}
        width={1}
        style={{ display: "none" }}
        alt=""
        src={`https://www.facebook.com/tr?id=${LEGISPRO_META_PIXEL_ID}&ev=PageView&noscript=1`}
      />
    </noscript>
  );
}
