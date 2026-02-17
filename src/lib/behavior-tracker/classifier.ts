/**
 * Classificador de leads
 * Unifica scoring e classificação
 */

import {
  loadBehaviorData,
  saveBehaviorData,
  type UserBehaviorData,
} from "./storage-manager";
import { scoreBehaviorData, type ScoringResult } from "./scoring";
import { inferLegalTypeFromVisits } from "./legal-type-inference";
import { behaviorDebug } from "./debug";

export interface ClassificationResult {
  data: UserBehaviorData;
  scoring: ScoringResult;
  inferredLegalType: string | null;
  shouldAlert: boolean;
}

/**
 * Classifica lead atual e retorna resultado completo
 */
export function classifyCurrentLead(): ClassificationResult | null {
  const data = loadBehaviorData();
  if (!data) return null;

  // Calcular score
  const scoring = scoreBehaviorData(data);

  // Inferir tipo de direito
  const inferredLegalType = inferLegalTypeFromVisits(data.visits);

  // Atualizar dados com novo score e classificação
  const updated: UserBehaviorData = {
    ...data,
    score: scoring.score,
    classification: scoring.classification,
  };

  saveBehaviorData(updated);

  // Verificar se deve disparar alerta
  const shouldAlert =
    scoring.classification === "hot" &&
    data.providedData.consent &&
    !data.alertSent;

  behaviorDebug("lead:classified", {
    score: scoring.score,
    classification: scoring.classification,
    probability: scoring.probability,
    shouldAlert,
    consent: data.providedData.consent,
    inferredLegalType: inferredLegalType || "unknown",
    visits: data.visits.length,
    breakdown: scoring.breakdown,
  });

  return {
    data: updated,
    scoring,
    inferredLegalType,
    shouldAlert,
  };
}

/**
 * Verifica se lead deve ser atualizado
 */
export function shouldUpdateLead(): boolean {
  const data = loadBehaviorData();
  if (!data) return false;

  // Atualizar se passou mais de 1 minuto desde última atualização
  const timeSinceUpdate = Date.now() - data.timestamp;
  return timeSinceUpdate > 60 * 1000; // 1 minuto
}
