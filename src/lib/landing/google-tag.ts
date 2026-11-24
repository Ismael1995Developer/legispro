/**
 * Google Tag da landing (GTM-TSWS4N76). ID público, não é segredo.
 * Não entra no painel. O script só é injetado depois do consentimento
 * de marketing, o mesmo cookie do Pixel.
 */

export const GTM_ID = "GTM-TSWS4N76";

/** dataLayer + gtag, e em seguida o gtm.js assíncrono do container. */
export function buildGoogleTagScript(id: string): string {
  if (!/^GTM-[A-Z0-9]+$/.test(id)) {
    throw new Error("GTM ID inválido");
  }
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${id}';var n=document.getElementsByTagName('script')[0];n.parentNode.insertBefore(s,n);`;
}
