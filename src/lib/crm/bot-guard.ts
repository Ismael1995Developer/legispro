/**
 * Heurísticas anti-bot do servidor para a ingestão do CRM.
 *
 * Decisão de projeto: bots são MARCADOS (isBot), não descartados — assim ficam
 * separáveis no painel. Apenas payloads malformados (lixo) são rejeitados.
 * A Fase 2 acrescenta verificação do Cloudflare Turnstile sobre esta base.
 */

import type { NextRequest } from "next/server";
import type { TrackRequest } from "./types";

const BOT_UA_REGEX =
  /(bot|crawler|spider|headless|selenium|phantom|puppeteer|playwright|scrapy|python-requests|curl|wget)/i;

export interface BotAssessment {
  isBot: boolean;
  botScore: number;
  reasons: string[];
  hardInvalid: boolean; // payload malformado → rejeitar (não é lead real)
}

export function assessTrackRequest(
  request: NextRequest,
  body: TrackRequest,
): BotAssessment {
  const reasons: string[] = [];
  let score = 0;
  let hardInvalid = false;

  const ua = request.headers.get("user-agent") || "";
  const acceptLanguage = request.headers.get("accept-language");

  if (!ua.trim()) {
    score += 2;
    reasons.push("missing_user_agent");
  }
  if (ua && BOT_UA_REGEX.test(ua)) {
    score += 4;
    reasons.push("bot_user_agent");
  }
  if (!acceptLanguage) {
    score += 1;
    reasons.push("missing_accept_language");
  }

  const snap = body.snapshot;
  if (!snap || !Array.isArray(snap.visits)) {
    reasons.push("invalid_visits_shape");
    return { isBot: true, botScore: score + 4, reasons, hardInvalid: true };
  }

  if (snap.visits.length > 50) {
    score += 2;
    reasons.push("abnormal_visit_volume");
  }

  const badMetrics = snap.visits.some(
    (v) =>
      typeof v.page !== "string" ||
      typeof v.timeOnPage !== "number" ||
      v.timeOnPage < 0 ||
      v.timeOnPage > 43200 ||
      v.clicks < 0 ||
      v.clicks > 500 ||
      v.scrollDepth < 0 ||
      v.scrollDepth > 100,
  );
  if (badMetrics) {
    hardInvalid = true;
    reasons.push("invalid_visit_metrics");
  }

  return {
    isBot: score >= 4 || hardInvalid,
    botScore: score,
    reasons,
    hardInvalid,
  };
}
