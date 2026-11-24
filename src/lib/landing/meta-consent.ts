/**
 * Consentimento de marketing da landing do LegisPro.
 *
 * Cookie (não localStorage): o servidor precisa da mesma decisão para decidir
 * se o beacon noscript entra no HTML. Sem decisão, o Pixel não carrega.
 *
 * O dataset da landing é fixo e público. Não é o pixel do CRM
 * (`NEXT_PUBLIC_FB_PIXEL_ID`) nem o do site da LeadForge.
 */

export const LEGISPRO_META_PIXEL_ID = "1484249093573500";

export const META_CONSENT_COOKIE = "lp_mkt_consent";
export const META_CONSENT_EVENT = "lp-mkt-consent";
export const LANDING_PAGEVIEW_KEY = "lp_meta_pv";

export type MarketingConsent = "granted" | "denied";

export function parseMarketingConsent(
  raw: string | null | undefined,
): MarketingConsent | null {
  if (raw === "granted" || raw === "denied") return raw;
  return null;
}

export function readCookie(header: string, name: string): string | null {
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    try {
      return decodeURIComponent(trimmed.slice(eq + 1));
    } catch {
      return null;
    }
  }
  return null;
}

/** Cookie do host da landing. Sem `Domain`: não vaza a decisão para a LeadForge. */
export function marketingConsentCookie(
  decision: MarketingConsent,
  secure: boolean,
): string {
  const secureAttr = secure ? "; Secure" : "";
  return `${META_CONSENT_COOKIE}=${decision}; Path=/; Max-Age=31536000; SameSite=Lax${secureAttr}`;
}

export function readDocumentConsent(): MarketingConsent | null {
  if (typeof document === "undefined") return null;
  return parseMarketingConsent(
    readCookie(document.cookie, META_CONSENT_COOKIE),
  );
}

export function writeDocumentConsent(decision: MarketingConsent): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const secure = window.location.protocol === "https:";
  document.cookie = marketingConsentCookie(decision, secure);
  window.dispatchEvent(new Event(META_CONSENT_EVENT));
}

/**
 * `true` só na primeira vez nesta aba. A recarga reutiliza o mesmo
 * `sessionStorage` e não dispara outro PageView.
 */
export function consumeLandingPageView(storage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}): boolean {
  if (storage.getItem(LANDING_PAGEVIEW_KEY) === "1") return false;
  storage.setItem(LANDING_PAGEVIEW_KEY, "1");
  return true;
}

/** Snippet do Pixel. Só é injetado depois do aceite de marketing. */
export function buildLandingPixelScript(pixelId: string): string {
  if (!/^\d{5,20}$/.test(pixelId)) {
    throw new Error("Pixel ID inválido");
  }
  return `if(!window.__lpMetaBooted){window.__lpMetaBooted=true;!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('consent','grant');fbq('init','${pixelId}');try{if(window.sessionStorage.getItem('${LANDING_PAGEVIEW_KEY}')!=='1'){fbq('track','PageView');window.sessionStorage.setItem('${LANDING_PAGEVIEW_KEY}','1');}}catch(e){}}`;
}
