import { readDocumentConsent } from "./meta-consent";

/** Evento de interação da landing. Só sai com o marketing aceito, e sem dado de processo. */
export function trackLandingInteraction(name: string): void {
  if (typeof window === "undefined") return;
  if (readDocumentConsent() !== "granted") return;
  window.fbq?.("trackCustom", name);
  window.gtag?.("event", name);
}
