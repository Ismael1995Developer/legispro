/**
 * Google Tag da landing (GTM-TSWS4N76). ID público, não é segredo.
 * Não entra no painel. O script só é injetado depois do consentimento
 * de marketing, o mesmo cookie do Pixel.
 *
 * Consent Mode v2 no modo básico: os quatro sinais nascem negados e passam a
 * concedidos no aceite. Sem aceite o script nem carrega, então nada vai ao
 * Google, como o aviso de cookies promete.
 */

import type { MarketingConsent } from "./meta-consent";

export const GTM_ID = "GTM-TSWS4N76";

export type GoogleConsent = Record<
  "ad_storage" | "ad_user_data" | "ad_personalization" | "analytics_storage",
  MarketingConsent
>;

export function googleConsent(decision: MarketingConsent): GoogleConsent {
  return {
    ad_storage: decision,
    ad_user_data: decision,
    ad_personalization: decision,
    analytics_storage: decision,
  };
}

/** Consentimento, dataLayer + gtag e, em seguida, o gtm.js do container. */
export function buildGoogleTagScript(id: string): string {
  if (!/^GTM-[A-Z0-9]+$/.test(id)) {
    throw new Error("GTM ID inválido");
  }
  const denied = JSON.stringify(googleConsent("denied"));
  const granted = JSON.stringify(googleConsent("granted"));
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('consent','default',${denied});gtag('consent','update',${granted});gtag('js',new Date());var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${id}';var n=document.getElementsByTagName('script')[0];n.parentNode.insertBefore(s,n);`;
}
