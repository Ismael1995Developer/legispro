import { readDocumentConsent } from "./meta-consent";

/**
 * Eventos do funil. O nome e os parâmetros são o contrato com o GA4: não mudar
 * sem ajustar os relatórios.
 */
export interface LandingEvents {
  start_trial_click: { placement: string };
  whatsapp_demo_click: { placement: string };
  select_plan: { plan_name: string; cycle: "monthly" | "yearly" };
  whatsapp_click: undefined;
  view_plans: undefined;
  landing_example_click: { placement: string };
  landing_demo_start: undefined;
  landing_demo_complete: undefined;
  landing_module: { module: string };
}

/**
 * Evento de interação da landing. Só sai com o marketing aceito, e sem dado de
 * processo. O `gtag` grava no `dataLayer`, de onde o GA4 lê: não empurrar o
 * mesmo evento de novo como objeto, senão ele conta em dobro.
 */
export function trackLandingInteraction<K extends keyof LandingEvents>(
  name: K,
  ...[params]: LandingEvents[K] extends undefined ? [] : [LandingEvents[K]]
): void {
  if (typeof window === "undefined") return;
  if (readDocumentConsent() !== "granted") return;
  window.fbq?.("trackCustom", name, params ?? {});
  window.gtag?.("event", name, params ?? {});
}
