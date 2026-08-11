/**
 * Classifica o canal de aquisição de um lead a partir do referrer/UTM da
 * PRIMEIRA visita — chamada só uma vez, na criação do Lead (ver
 * `lead-repository.ts`), nunca recalculada depois (mesmo princípio de
 * imutabilidade já aplicado a `firstReferrer`/`utm`/`landingPage`: Épico 21
 * — "nunca sobrescrever silenciosamente a origem inicial").
 *
 * Precedência: UTM explícito > click id de plataforma de ads (gclid/fbclid)
 * > referrer > "SITE" (fallback quando nada é reconhecível — Épico 19).
 */

import type { MarketingChannel } from "@/lib/marketing/channels";

export interface ClassifyLeadSourceInput {
  firstReferrer?: string | null;
  utm?: Record<string, string> | null;
  landingPage?: string | null;
}

function hostnameOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function classifyLeadSource(
  input: ClassifyLeadSourceInput,
): MarketingChannel {
  const utm = input.utm ?? {};
  const utmSource = (utm.utm_source ?? "").toLowerCase();
  const utmMedium = (utm.utm_medium ?? "").toLowerCase();
  const isPaidMedium = /cpc|ppc|paid|ads/.test(utmMedium);

  if (utmSource) {
    if (utmSource.includes("google")) return "GOOGLE_ADS";
    if (
      utmSource.includes("gbp") ||
      utmSource.includes("business") ||
      utmSource.includes("gmb")
    )
      return "GOOGLE_BUSINESS";
    if (utmSource.includes("indic")) return "INDICACAO";
    if (utmSource.includes("whatsapp") || utmSource.includes("wpp"))
      return "WHATSAPP";
    if (utmSource.includes("instagram") || utmSource.includes("ig"))
      return isPaidMedium ? "META_ADS" : "INSTAGRAM";
    if (
      utmSource.includes("facebook") ||
      utmSource.includes("fb") ||
      utmSource.includes("meta")
    )
      return isPaidMedium ? "META_ADS" : "FACEBOOK";
    return "OUTRO";
  }

  // Auto-tagging de plataformas de ads mesmo sem utm_source explícito.
  if (utm.gclid) return "GOOGLE_ADS";
  if (utm.fbclid) return "META_ADS";

  // Sem UTM: o referrer distingue busca orgânica de redes sociais.
  const referrerHost = hostnameOf(input.firstReferrer);
  if (referrerHost) {
    if (referrerHost.includes("business.google") || referrerHost === "g.page")
      return "GOOGLE_BUSINESS";
    if (
      referrerHost.includes("google.") ||
      referrerHost.includes("bing.") ||
      referrerHost.includes("yahoo.") ||
      referrerHost.includes("duckduckgo.")
    ) {
      return "ORGANICO";
    }
    if (referrerHost.includes("facebook.") || referrerHost.includes("fb.com"))
      return "FACEBOOK";
    if (referrerHost.includes("instagram.")) return "INSTAGRAM";
    if (referrerHost.includes("whatsapp.")) return "WHATSAPP";
  }

  // Acesso direto (sem UTM, sem referrer reconhecível: digitou a URL, app,
  // favorito) — o rótulo mais honesto disponível é "Site" (Épico 19).
  return "SITE";
}
