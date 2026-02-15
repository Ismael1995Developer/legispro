/**
 * Sistema de pontuação e classificação de leads
 * Calcula score baseado em comportamento e classifica como Frio/Morno/Quente
 */

import type {
  UserBehaviorData,
  Visit,
  Interactions,
  ProvidedData,
} from "./storage-manager";

export type LeadClassification = "cold" | "warm" | "hot";

export interface ScoringResult {
  score: number;
  classification: LeadClassification;
  probability: number; // 0-100%
  breakdown: {
    visits: number;
    time: number;
    scroll: number;
    calculator: number;
    assistant: number;
    whatsapp: number;
    appointment: number;
    newsletter: number;
    dataProvided: number;
    multipleVisits: number;
  };
}

const SCORING_RULES = {
  visitCategory: 10, // Visita categoria jurídica
  timeOver3min: 15, // Tempo > 3min
  scrollOver70: 10, // Scroll > 70%
  calculatorUsed: 25, // Calculadora usada
  nameEmailProvided: 30, // Nome + email
  appointmentClick: 50, // Clique agendamento
  whatsappClick: 40, // Clique WhatsApp
  newsletter: 20, // Newsletter
  multipleVisits: 5, // +5 por visita adicional (max 3)
  assistantCompleted: 35, // Assistente completo
};

const CLASSIFICATION_THRESHOLDS = {
  coldMax: 39, // 0-39
  warmMax: 69, // 40-69
};

/**
 * Calcula score total baseado em dados comportamentais
 */
export function calculateScore(
  visits: Visit[],
  interactions: Interactions,
  providedData: ProvidedData,
): ScoringResult {
  const breakdown = {
    visits: 0,
    time: 0,
    scroll: 0,
    calculator: 0,
    assistant: 0,
    whatsapp: 0,
    appointment: 0,
    newsletter: 0,
    dataProvided: 0,
    multipleVisits: 0,
  };

  let totalScore = 0;

  // Pontos por visitas a categorias jurídicas
  const legalCategoryVisits = visits.filter((v) =>
    v.page.includes("/servicos/"),
  ).length;
  breakdown.visits = legalCategoryVisits * SCORING_RULES.visitCategory;
  totalScore += breakdown.visits;

  // Pontos por tempo na página (> 3min)
  const totalTime = visits.reduce((sum, v) => sum + v.timeOnPage, 0);
  if (totalTime > 180) {
    // 3 minutos = 180 segundos
    breakdown.time = SCORING_RULES.timeOver3min;
    totalScore += breakdown.time;
  }

  // Pontos por scroll depth (> 70%)
  const avgScrollDepth =
    visits.reduce((sum, v) => sum + v.scrollDepth, 0) / visits.length || 0;
  if (avgScrollDepth > 70) {
    breakdown.scroll = SCORING_RULES.scrollOver70;
    totalScore += breakdown.scroll;
  }

  // Pontos por uso de calculadora
  if (interactions.calculatorUsed) {
    breakdown.calculator = SCORING_RULES.calculatorUsed;
    totalScore += breakdown.calculator;
  }

  // Pontos por uso de assistente virtual
  if (interactions.assistantUsed && interactions.assistantFlow) {
    const flowLength = interactions.assistantFlow.length;
    if (flowLength >= 3) {
      // Considerar completo se tiver pelo menos 3 passos
      breakdown.assistant = SCORING_RULES.assistantCompleted;
      totalScore += breakdown.assistant;
    }
  }

  // Pontos por clique em WhatsApp
  if (interactions.whatsappClicks > 0) {
    breakdown.whatsapp = SCORING_RULES.whatsappClick;
    totalScore += breakdown.whatsapp;
  }

  // Pontos por clique em agendamento
  if (interactions.schedulingClicks > 0) {
    breakdown.appointment = SCORING_RULES.appointmentClick;
    totalScore += breakdown.appointment;
  }

  // Pontos por newsletter
  if (interactions.newsletter) {
    breakdown.newsletter = SCORING_RULES.newsletter;
    totalScore += breakdown.newsletter;
  }

  // Pontos por dados fornecidos (nome + email)
  if (providedData.name && providedData.email) {
    breakdown.dataProvided = SCORING_RULES.nameEmailProvided;
    totalScore += breakdown.dataProvided;
  }

  // Pontos por múltiplas visitas (max 3 visitas = +15 pontos)
  const uniqueVisits = new Set(visits.map((v) => v.page)).size;
  if (uniqueVisits > 1) {
    const bonusVisits = Math.min(uniqueVisits - 1, 3);
    breakdown.multipleVisits = bonusVisits * SCORING_RULES.multipleVisits;
    totalScore += breakdown.multipleVisits;
  }

  // Limitar score máximo a 100
  totalScore = Math.min(100, totalScore);

  // Classificar
  const classification = classifyLead(totalScore);

  // Calcular probabilidade (score já é 0-100)
  const probability = totalScore;

  return {
    score: totalScore,
    classification,
    probability,
    breakdown,
  };
}

/**
 * Classifica lead baseado no score
 */
export function classifyLead(score: number): LeadClassification {
  if (score > CLASSIFICATION_THRESHOLDS.warmMax) {
    return "hot";
  } else if (score > CLASSIFICATION_THRESHOLDS.coldMax) {
    return "warm";
  } else {
    return "cold";
  }
}

/**
 * Calcula score e classificação para dados comportamentais
 */
export function scoreBehaviorData(data: UserBehaviorData): ScoringResult {
  return calculateScore(data.visits, data.interactions, data.providedData);
}
