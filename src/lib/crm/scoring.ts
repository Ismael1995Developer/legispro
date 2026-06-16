/**
 * Scoring de leads — versão server-side (sem dependência de window/localStorage).
 *
 * Porta fiel de src/lib/behavior-tracker/scoring.ts. O score e a classificação
 * são SEMPRE recalculados aqui no servidor; o número que vem do cliente é ignorado.
 * Mantemos o baseline idêntico ao do cliente para previsibilidade; ajustes de
 * calibração (ex.: decaimento por inatividade) ficam para a fase de ML.
 */

import type {
  LeadTemperature,
  TrackInteractions,
  TrackProvidedData,
  TrackVisit,
} from "./types";

export interface ScoreBreakdown {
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
}

export interface ScoreResult {
  score: number; // 0-100
  temperature: LeadTemperature;
  probability: number; // 0-100 (== score no baseline)
  breakdown: ScoreBreakdown;
}

const RULES = {
  visitCategory: 10, // visita a categoria jurídica (/servicos/)
  timeOver3min: 15, // tempo total > 3 min
  scrollOver70: 10, // scroll médio > 70%
  calculatorUsed: 25,
  nameEmailProvided: 30,
  appointmentClick: 50,
  whatsappClick: 40,
  newsletter: 20,
  multipleVisits: 5, // por visita única adicional (máx. 3)
  assistantCompleted: 35, // assistente com fluxo >= 3 passos
} as const;

const THRESHOLDS = { coldMax: 39, warmMax: 69 } as const;

export function classifyTemperature(score: number): LeadTemperature {
  if (score > THRESHOLDS.warmMax) return "hot";
  if (score > THRESHOLDS.coldMax) return "warm";
  return "cold";
}

export function computeScore(
  visits: TrackVisit[],
  interactions: TrackInteractions,
  providedData: TrackProvidedData,
): ScoreResult {
  const breakdown: ScoreBreakdown = {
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

  let total = 0;

  // Visitas a categorias jurídicas
  const legalCategoryVisits = visits.filter((v) =>
    v.page.includes("/servicos/"),
  ).length;
  breakdown.visits = legalCategoryVisits * RULES.visitCategory;
  total += breakdown.visits;

  // Tempo total na navegação
  const totalTime = visits.reduce((sum, v) => sum + (v.timeOnPage || 0), 0);
  if (totalTime > 180) {
    breakdown.time = RULES.timeOver3min;
    total += breakdown.time;
  }

  // Scroll médio
  const avgScroll =
    visits.length > 0
      ? visits.reduce((sum, v) => sum + (v.scrollDepth || 0), 0) / visits.length
      : 0;
  if (avgScroll > 70) {
    breakdown.scroll = RULES.scrollOver70;
    total += breakdown.scroll;
  }

  // Calculadora
  if (interactions.calculatorUsed) {
    breakdown.calculator = RULES.calculatorUsed;
    total += breakdown.calculator;
  }

  // Assistente virtual (considerada "completa" com 3+ passos)
  if (
    interactions.assistantUsed &&
    interactions.assistantFlow &&
    interactions.assistantFlow.length >= 3
  ) {
    breakdown.assistant = RULES.assistantCompleted;
    total += breakdown.assistant;
  }

  // Cliques de conversão
  if (interactions.whatsappClicks > 0) {
    breakdown.whatsapp = RULES.whatsappClick;
    total += breakdown.whatsapp;
  }
  if (interactions.schedulingClicks > 0) {
    breakdown.appointment = RULES.appointmentClick;
    total += breakdown.appointment;
  }

  // Newsletter
  if (interactions.newsletter) {
    breakdown.newsletter = RULES.newsletter;
    total += breakdown.newsletter;
  }

  // Dados de contato fornecidos
  if (providedData.name && providedData.email) {
    breakdown.dataProvided = RULES.nameEmailProvided;
    total += breakdown.dataProvided;
  }

  // Múltiplas páginas únicas (bônus, máx. 3)
  const uniqueVisits = new Set(visits.map((v) => v.page)).size;
  if (uniqueVisits > 1) {
    const bonus = Math.min(uniqueVisits - 1, 3);
    breakdown.multipleVisits = bonus * RULES.multipleVisits;
    total += breakdown.multipleVisits;
  }

  const score = Math.min(100, total);

  return {
    score,
    temperature: classifyTemperature(score),
    probability: score,
    breakdown,
  };
}
