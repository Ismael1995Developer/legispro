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
        email: classification.data.providedData.email || getEmailByUserId(),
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

      console.error(
        "Erro ao enviar alerta de lead quente:",
        response.status,
        details,
      );
      return false;
    }

    return true;
  } catch (error) {
    console.error("Erro ao enviar alerta de lead quente:", error);
    return false;
  }
}
