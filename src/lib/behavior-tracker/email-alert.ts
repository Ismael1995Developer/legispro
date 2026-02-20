/**
 * Disparo automático de email quando lead vira quente
 * Envia email para advkarinecorreia@gmail.com com informações do lead
 */

import type { ClassificationResult } from "./classifier";
import { getEmailByUserId } from "./uuid-manager";

const ALERT_EMAIL_ENDPOINT = "/api/behavior/alert";

/**
 * Dispara alerta de lead quente via API
 */
export async function sendHotLeadAlert(
  classification: ClassificationResult,
): Promise<boolean> {
  try {
    const resolvedEmail =
      classification.data.providedData.email || getEmailByUserId();

    // #region agent log
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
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
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion

    const response = await fetch(ALERT_EMAIL_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userId: classification.data.userId,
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

      // #region agent log
      fetch(
        "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            runId: "pre-fix-1",
            hypothesisId: "H1",
            location: "email-alert.ts:response_not_ok",
            message: "API de alerta retornou erro",
            data: {
              status: response.status,
              errorCode,
              missingVarsCount,
            },
            timestamp: Date.now(),
          }),
        },
      ).catch(() => {});
      // #endregion

      console.error(
        "Erro ao enviar alerta de lead quente:",
        response.status,
        details,
      );
      return false;
    }

    return true;
  } catch (error) {
    // #region agent log
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        runId: "pre-fix-1",
        hypothesisId: "H4",
        location: "email-alert.ts:request_exception",
        message: "Falha ao chamar API de alerta",
        data: {
          errorName: error instanceof Error ? error.name : "unknown",
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion

    console.error("Erro ao enviar alerta de lead quente:", error);
    return false;
  }
}
