/**
 * Disparo automático de email quando lead vira quente
 * Envia email para advkarinecorreia@gmail.com com informações do lead
 */

import type { ClassificationResult } from "./classifier";

const ALERT_EMAIL_ENDPOINT = "/api/behavior/alert";
const AGENT_LOG_ENDPOINT =
  "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44";
const SHOULD_SEND_AGENT_LOG = process.env.NODE_ENV === "development";
const SMTP_CONFIG_RETRY_COOLDOWN_MS = 60 * 1000;
let nextAllowedAttemptAt = 0;

type AgentLogPayload = {
  runId: string;
  hypothesisId: string;
  location: string;
  message: string;
  data: Record<string, unknown>;
  timestamp: number;
};

function sendAgentLog(payload: AgentLogPayload) {
  if (!SHOULD_SEND_AGENT_LOG) return;
  fetch(AGENT_LOG_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

/**
 * Dispara alerta de lead quente via API
 */
export async function sendHotLeadAlert(
  classification: ClassificationResult,
): Promise<boolean> {
  if (Date.now() < nextAllowedAttemptAt) {
    return false;
  }

  try {
    const trackingCode = classification.data.userId;
    const resolvedEmail = classification.data.providedData.email;

    // #region agent log
    sendAgentLog({
      runId: "pre-fix-1",
      hypothesisId: "H3",
      location: "email-alert.ts:request_start",
      message: "Preparando requisição para /api/behavior/alert",
      data: {
        classification: classification.data.classification,
        score: classification.scoring.score,
        probability: classification.scoring.probability,
        hasName: Boolean(classification.data.providedData.name),
        hasEmail: Boolean(resolvedEmail),
        trackingCode,
      },
      timestamp: Date.now(),
    });
    // #endregion

    const response = await fetch(ALERT_EMAIL_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userId: classification.data.userId,
        trackingCode,
        classification: classification.data.classification,
        score: classification.scoring.score,
        probability: classification.scoring.probability,
        inferredLegalType: classification.inferredLegalType,
        name: classification.data.providedData.name,
        email: resolvedEmail,
        phone: classification.data.providedData.phone,
        visits: classification.data.visits.slice(-5), // Últimas 5 visitas
        interactions: classification.data.interactions,
        whatsappOrigins:
          classification.data.interactions.whatsappOrigins.slice(-3), // Últimas 3 origens
        schedulingOrigins:
          classification.data.interactions.schedulingOrigins.slice(-3), // Últimas 3 origens
        timestamp: Date.now(),
      }),
    });

    if (!response.ok) {
      let details: unknown = null;

      try {
        const contentType = response.headers.get("content-type") || "";
        details = contentType.includes("application/json")
          ? await response.json()
          : await response.text();
      } catch {
        details = null;
      }

      const detailsRecord =
        details && typeof details === "object"
          ? (details as Record<string, unknown>)
          : null;
      const missingVarsCount = Array.isArray(detailsRecord?.missingVars)
        ? detailsRecord?.missingVars.length
        : 0;
      const errorCode =
        typeof detailsRecord?.error === "string" ? detailsRecord.error : null;

      if (errorCode === "SMTP_NOT_CONFIGURED") {
        nextAllowedAttemptAt = Date.now() + SMTP_CONFIG_RETRY_COOLDOWN_MS;
      }

      // #region agent log
      sendAgentLog({
        runId: "pre-fix-1",
        hypothesisId: "H1",
        location: "email-alert.ts:response_not_ok",
        message: "API de alerta retornou erro",
        data: {
          status: response.status,
          errorCode: errorCode ?? "unknown",
          missingVarsCount,
        },
        timestamp: Date.now(),
      });
      // #endregion

      console.error(
        "Erro ao enviar alerta de lead quente:",
        response.status,
        details,
      );
      return false;
    }

    nextAllowedAttemptAt = 0;
    return true;
  } catch (error) {
    // #region agent log
    sendAgentLog({
      runId: "pre-fix-1",
      hypothesisId: "H4",
      location: "email-alert.ts:request_exception",
      message: "Falha ao chamar API de alerta",
      data: {
        errorName: error instanceof Error ? error.name : "unknown",
      },
      timestamp: Date.now(),
    });
    // #endregion

    console.error("Erro ao enviar alerta de lead quente:", error);
    return false;
  }
}
