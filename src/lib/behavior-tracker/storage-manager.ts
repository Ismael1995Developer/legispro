/**
 * Gerenciador de armazenamento local
 * Usa localStorage com fallback para IndexedDB (futuro)
 * Gerencia dados comportamentais com expiração de 90 dias
 */

import { getOrCreateUserId } from "./uuid-manager";

const STORAGE_KEY = "behavior-data";
const STORAGE_EXPIRY = 90 * 24 * 60 * 60 * 1000; // 90 dias

function normalizeText(value: string | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized || undefined;
}

function normalizeEmail(value: string | undefined): string | undefined {
  const normalized = normalizeText(value);
  return normalized ? normalized.toLowerCase() : undefined;
}

export interface Visit {
  page: string;
  timeOnPage: number;
  scrollDepth: number;
  clicks: number;
  timestamp: number;
}

export interface InteractionClickEvent {
  origin: string;
  label?: string;
  elementType?: "button" | "link" | "cta" | "other";
  timestamp: number;
}

export interface Interactions {
  calculatorUsed: boolean;
  calculatorData?: Record<string, unknown>;
  assistantUsed: boolean;
  assistantFlow?: string[];
  whatsappClicks: number;
  whatsappOrigins: string[];
  whatsappEvents?: InteractionClickEvent[];
  schedulingClicks: number;
  schedulingOrigins: string[];
  schedulingEvents?: InteractionClickEvent[];
  newsletter: boolean;
  newsletterEmail?: string;
}

export interface ProvidedData {
  name?: string;
  email?: string;
  phone?: string;
  consent: boolean;
  consentTimestamp?: number;
}

/** Um "toque" de atribuição: de onde a visita veio, capturado quando há
 * sinal reconhecível (UTM, gclid/fbclid ou referrer externo) — visitas sem
 * nenhum desses (navegação interna, acesso direto) não geram um toque novo. */
export interface AttributionTouch {
  referrer?: string;
  utm?: Record<string, string>;
  landingPage?: string;
  capturedAt: number;
}

export interface UserBehaviorData {
  userId: string;
  firstVisit: number;
  lastVisit: number;
  visits: Visit[];
  interactions: Interactions;
  providedData: ProvidedData;
  score: number;
  classification: "cold" | "warm" | "hot";
  alertSent: boolean;
  timestamp: number;
  /** Primeiro toque com sinal — congelado após definido (nunca sobrescrito). */
  firstTouch?: AttributionTouch;
  /** Toque mais recente com sinal — sempre atualizado (base do last-touch). */
  currentTouch?: AttributionTouch;
}

/**
 * Carrega dados comportamentais do storage
 */
export function loadBehaviorData(): UserBehaviorData | null {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return null;
  }

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;

    const data: UserBehaviorData = JSON.parse(stored);

    // Verificar se expirou
    if (data.timestamp && Date.now() - data.timestamp > STORAGE_EXPIRY) {
      // Dados expirados - limpar e criar novo
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    // Verificar se userId ainda é válido
    const currentUserId = getOrCreateUserId();
    if (data.userId !== currentUserId) {
      // Usuário diferente - remover registro para evitar mistura indevida.
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    return data;
  } catch (error) {
    console.error("Erro ao carregar dados comportamentais:", error);
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

/**
 * Salva dados comportamentais no storage
 */
export function saveBehaviorData(data: Partial<UserBehaviorData>): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }

  try {
    const existing = loadBehaviorData();
    const userId = getOrCreateUserId();

    const now = Date.now();
    const normalizedName = normalizeText(data.providedData?.name);
    const normalizedEmail = normalizeEmail(data.providedData?.email);
    const normalizedPhone = normalizeText(data.providedData?.phone);
    const normalizedNewsletterEmail = normalizeEmail(
      data.interactions?.newsletterEmail,
    );

    const updated: UserBehaviorData = {
      userId,
      firstVisit: existing?.firstVisit || now,
      lastVisit: now,
      visits: data.visits || existing?.visits || [],
      interactions: {
        calculatorUsed:
          data.interactions?.calculatorUsed ??
          existing?.interactions.calculatorUsed ??
          false,
        calculatorData:
          data.interactions?.calculatorData ??
          existing?.interactions.calculatorData,
        assistantUsed:
          data.interactions?.assistantUsed ??
          existing?.interactions.assistantUsed ??
          false,
        assistantFlow:
          data.interactions?.assistantFlow ??
          existing?.interactions.assistantFlow ??
          [],
        whatsappClicks:
          data.interactions?.whatsappClicks !== undefined
            ? data.interactions.whatsappClicks
            : existing?.interactions.whatsappClicks || 0,
        whatsappOrigins:
          data.interactions?.whatsappOrigins ??
          existing?.interactions.whatsappOrigins ??
          [],
        whatsappEvents:
          data.interactions?.whatsappEvents ??
          existing?.interactions.whatsappEvents ??
          [],
        schedulingClicks:
          data.interactions?.schedulingClicks !== undefined
            ? data.interactions.schedulingClicks
            : existing?.interactions.schedulingClicks || 0,
        schedulingOrigins:
          data.interactions?.schedulingOrigins ??
          existing?.interactions.schedulingOrigins ??
          [],
        schedulingEvents:
          data.interactions?.schedulingEvents ??
          existing?.interactions.schedulingEvents ??
          [],
        newsletter:
          data.interactions?.newsletter !== undefined
            ? data.interactions.newsletter
            : existing?.interactions.newsletter || false,
        newsletterEmail:
          normalizedNewsletterEmail ?? existing?.interactions.newsletterEmail,
      },
      providedData: {
        name: normalizedName ?? existing?.providedData.name,
        email: normalizedEmail ?? existing?.providedData.email,
        phone: normalizedPhone ?? existing?.providedData.phone,
        consent:
          data.providedData?.consent ?? existing?.providedData.consent ?? false,
        consentTimestamp:
          data.providedData?.consentTimestamp ??
          existing?.providedData.consentTimestamp,
      },
      score: data.score !== undefined ? data.score : existing?.score || 0,
      classification: data.classification ?? existing?.classification ?? "cold",
      alertSent: data.alertSent ?? existing?.alertSent ?? false,
      timestamp: now,
      firstTouch: existing?.firstTouch ?? data.firstTouch,
      currentTouch: data.currentTouch ?? existing?.currentTouch,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (error) {
    console.error("Erro ao salvar dados comportamentais:", error);
  }
}

/**
 * Limpa dados comportamentais (útil para testes ou reset)
 */
export function clearBehaviorData(): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }

  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("Erro ao limpar dados comportamentais:", error);
  }
}

/**
 * Adiciona uma nova visita
 */
export function addVisit(visit: Omit<Visit, "timestamp">): void {
  const existing = loadBehaviorData();
  const visits = existing?.visits || [];
  visits.push({
    ...visit,
    timestamp: Date.now(),
  });

  saveBehaviorData({ visits });
}

/**
 * Atualiza interações
 */
export function updateInteractions(updates: Partial<Interactions>): void {
  const existing = loadBehaviorData();
  const interactions = existing?.interactions || {
    calculatorUsed: false,
    assistantUsed: false,
    whatsappClicks: 0,
    whatsappOrigins: [],
    whatsappEvents: [],
    schedulingClicks: 0,
    schedulingOrigins: [],
    schedulingEvents: [],
    newsletter: false,
  };

  saveBehaviorData({
    interactions: {
      ...interactions,
      ...updates,
    },
  });
}

/**
 * Atualiza dados fornecidos pelo usuário
 */
export function updateProvidedData(updates: Partial<ProvidedData>): void {
  const existing = loadBehaviorData();
  const providedData = existing?.providedData || {
    consent: false,
  };
  const normalizedName =
    updates.name !== undefined ? normalizeText(updates.name) : undefined;
  const normalizedEmail =
    updates.email !== undefined ? normalizeEmail(updates.email) : undefined;
  const normalizedPhone =
    updates.phone !== undefined ? normalizeText(updates.phone) : undefined;

  saveBehaviorData({
    providedData: {
      ...providedData,
      ...updates,
      name: normalizedName,
      email: normalizedEmail,
      phone: normalizedPhone,
    },
  });
}

/**
 * Registra um toque de atribuição quando há sinal reconhecível (UTM,
 * gclid/fbclid ou referrer). `firstTouch` é congelado na primeira vez (nunca
 * sobrescrito depois); `currentTouch` é sempre atualizado — é isso que
 * alimenta o last-touch real no servidor (ver crm-sync.ts/lead-repository.ts).
 * Sem nenhum sinal (navegação interna, acesso direto), não faz nada.
 */
export function captureAttributionTouch(
  touch: Omit<AttributionTouch, "capturedAt">,
): void {
  const hasUtm = Boolean(touch.utm && Object.keys(touch.utm).length > 0);
  if (!hasUtm && !touch.referrer) return;

  const captured: AttributionTouch = { ...touch, capturedAt: Date.now() };
  const existing = loadBehaviorData();
  saveBehaviorData({
    firstTouch: existing?.firstTouch ?? captured,
    currentTouch: captured,
  });
}
