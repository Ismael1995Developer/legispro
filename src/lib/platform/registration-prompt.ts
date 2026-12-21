/**
 * Feature-077 (LeadForge): popup dos dados cadastrais do titular que entrou
 * no teste grátis pelo Google. Regras puras (relógio injetado):
 *
 * - abre só nas últimas 48 h do teste, ainda não vencido;
 * - "Preencher depois" esconde por 12 h (cookie deste navegador);
 * - quem decide se falta algo é a LeadForge (`signupVia` + `profileComplete`).
 */

export const REGISTRATION_PROMPT_WINDOW_MS = 48 * 60 * 60 * 1000;
export const REGISTRATION_PROMPT_SNOOZE_SECONDS = 12 * 60 * 60;
export const REGISTRATION_PROMPT_COOKIE = "lp_dados_cadastrais_depois";

/** Teste ativo e faltando 48 h ou menos para vencer. */
export function inRegistrationPromptWindow(
  trialEndsAt: Date | null | undefined,
  now: Date,
): boolean {
  if (!trialEndsAt) return false;
  const left = trialEndsAt.getTime() - now.getTime();
  return left > 0 && left <= REGISTRATION_PROMPT_WINDOW_MS;
}

/** Resposta da LeadForge que pede o popup: conta do Google, dados faltando. */
export function registrationPromptNeeded(view: {
  signupVia: string | null;
  profileComplete: boolean;
}): boolean {
  return view.signupVia === "google" && view.profileComplete === false;
}
