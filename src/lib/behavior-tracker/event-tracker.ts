/**
 * Rastreador de eventos comportamentais
 * Captura clicks, scroll, tempo, interações com calculadora, etc.
 */

import {
  addVisit,
  updateInteractions,
  loadBehaviorData,
  type InteractionClickEvent,
} from "./storage-manager";
import {
  registerClientPageMetrics,
  shouldIgnoreTrackingSession,
} from "./client-bot-guard";
import { behaviorDebug } from "./debug";

export type EventType =
  | "click"
  | "scroll"
  | "time"
  | "calculator"
  | "assistant"
  | "whatsapp"
  | "appointment"
  | "newsletter";

export interface BehaviorEvent {
  type: EventType;
  timestamp: number;
  page: string;
  data: Record<string, unknown>;
}

// Estado interno para tracking
let currentPage = "";
let pageStartTime = 0;
let maxScrollDepth = 0;
let clickCount = 0;
let scrollTrackingInterval: NodeJS.Timeout | null = null;
let clickListener: ((event: MouseEvent) => void) | null = null;
let beforeUnloadListener: (() => void) | null = null;

interface ClickTrackingData {
  origin: string;
  label?: string;
  elementType?: "button" | "link" | "cta" | "other";
}

function normalizeClickTrackingData(
  input: string | ClickTrackingData,
): ClickTrackingData {
  if (typeof input === "string") {
    return { origin: input };
  }

  return {
    origin: input.origin,
    label: input.label,
    elementType: input.elementType || "other",
  };
}

function shouldSkipBotTracking(
  location: string,
  data?: Record<string, unknown>,
): boolean {
  if (!shouldIgnoreTrackingSession()) return false;

  behaviorDebug("tracking:ignored_bot_session", {
    location,
    ...(data || {}),
  });

  return true;
}

function clearRuntimeTrackingResources(): void {
  if (scrollTrackingInterval) {
    clearInterval(scrollTrackingInterval);
    scrollTrackingInterval = null;
  }

  if (typeof window !== "undefined") {
    if (clickListener) {
      window.removeEventListener("click", clickListener);
      clickListener = null;
    }
    if (beforeUnloadListener) {
      window.removeEventListener("beforeunload", beforeUnloadListener);
      beforeUnloadListener = null;
    }
  }
}

function resetPageTrackingState(): void {
  currentPage = "";
  pageStartTime = 0;
  maxScrollDepth = 0;
  clickCount = 0;
}

/**
 * Inicializa tracking de página
 */
export function initPageTracking(page: string): void {
  if (typeof window === "undefined") return;
  if (shouldSkipBotTracking("initPageTracking", { page })) {
    clearRuntimeTrackingResources();
    resetPageTrackingState();
    return;
  }

  // Resetar métricas
  currentPage = page;
  pageStartTime = Date.now();
  maxScrollDepth = 0;
  clickCount = 0;

  // Tracking de scroll
  if (scrollTrackingInterval) {
    clearInterval(scrollTrackingInterval);
  }

  scrollTrackingInterval = setInterval(() => {
    const scrollPercent = calculateScrollDepth();
    if (scrollPercent > maxScrollDepth) {
      maxScrollDepth = scrollPercent;
    }
  }, 500);

  // Remover listeners anteriores para evitar acúmulo em navegação SPA
  if (clickListener) {
    window.removeEventListener("click", clickListener);
  }
  if (beforeUnloadListener) {
    window.removeEventListener("beforeunload", beforeUnloadListener);
  }

  clickListener = () => {
    clickCount++;
  };
  beforeUnloadListener = () => {
    finalizePageTracking();
  };

  window.addEventListener("click", clickListener, { passive: true });
  window.addEventListener("beforeunload", beforeUnloadListener);

  behaviorDebug("page:init", { page });
}

/**
 * Calcula profundidade de scroll (0-100)
 */
function calculateScrollDepth(): number {
  if (typeof window === "undefined") return 0;

  const windowHeight = window.innerHeight;
  const documentHeight = document.documentElement.scrollHeight;
  const scrollTop = window.scrollY || document.documentElement.scrollTop;

  if (documentHeight <= windowHeight) return 100;

  const scrollableHeight = documentHeight - windowHeight;
  const scrolled = scrollTop;
  const percent = Math.min(
    100,
    Math.round((scrolled / scrollableHeight) * 100),
  );

  return percent;
}

/**
 * Finaliza tracking de página atual
 */
export function finalizePageTracking(): void {
  if (typeof window === "undefined" || !currentPage) return;

  clearRuntimeTrackingResources();

  const timeOnPage = Math.round((Date.now() - pageStartTime) / 1000); // em segundos
  registerClientPageMetrics({
    timeOnPage,
    clicks: clickCount,
    scrollDepth: maxScrollDepth,
  });

  if (
    shouldSkipBotTracking("finalizePageTracking", {
      page: currentPage,
      timeOnPage,
      clicks: clickCount,
      scrollDepth: maxScrollDepth,
    })
  ) {
    resetPageTrackingState();
    return;
  }

  // Salvar visita
  addVisit({
    page: currentPage,
    timeOnPage,
    scrollDepth: maxScrollDepth,
    clicks: clickCount,
  });

  behaviorDebug("page:finalize", {
    page: currentPage,
    timeOnPage,
    scrollDepth: maxScrollDepth,
    clicks: clickCount,
  });

  // Resetar estado para evitar duplicidade em chamadas subsequentes
  resetPageTrackingState();
}

/**
 * Rastreia uso de calculadora
 */
export function trackCalculatorUse(data: {
  inputs: Record<string, unknown>;
  result?: Record<string, unknown>;
}): void {
  if (typeof window === "undefined") return;
  if (shouldSkipBotTracking("trackCalculatorUse")) return;

  updateInteractions({
    calculatorUsed: true,
    calculatorData: {
      inputs: data.inputs,
      result: data.result,
      timestamp: Date.now(),
    },
  });

  behaviorDebug("event:calculator", {
    hasInputs: Object.keys(data.inputs || {}).length > 0,
    hasResult: Boolean(data.result),
  });
}

/**
 * Rastreia uso de assistente virtual
 */
export function trackAssistantUse(flow: string[]): void {
  if (typeof window === "undefined") return;
  if (shouldSkipBotTracking("trackAssistantUse")) return;

  // Carregar dados existentes
  const existing = loadBehaviorData();

  const currentFlow = existing?.interactions?.assistantFlow || [];

  updateInteractions({
    assistantUsed: true,
    assistantFlow: [...currentFlow, ...flow],
  });

  behaviorDebug("event:assistant", { flowSteps: flow.length });
}

/**
 * Rastreia clique em WhatsApp
 */
export function trackWhatsAppClick(input: string | ClickTrackingData): void {
  if (typeof window === "undefined") return;
  if (shouldSkipBotTracking("trackWhatsAppClick")) return;
  const clickData = normalizeClickTrackingData(input);

  // Carregar dados existentes
  const existing = loadBehaviorData();

  const currentClicks = existing?.interactions?.whatsappClicks || 0;
  const currentOrigins = existing?.interactions?.whatsappOrigins || [];
  const currentEvents = existing?.interactions?.whatsappEvents || [];
  const nextEvent: InteractionClickEvent = {
    origin: clickData.origin,
    label: clickData.label,
    elementType: clickData.elementType || "other",
    timestamp: Date.now(),
  };

  updateInteractions({
    whatsappClicks: currentClicks + 1,
    whatsappOrigins: [...currentOrigins, clickData.origin],
    whatsappEvents: [...currentEvents, nextEvent],
  });

  behaviorDebug("event:whatsapp", {
    origin: clickData.origin,
    label: clickData.label || "unknown",
    elementType: clickData.elementType || "other",
    total: currentClicks + 1,
  });
}

/**
 * Rastreia clique em agendamento
 */
export function trackAppointmentClick(input: string | ClickTrackingData): void {
  if (typeof window === "undefined") return;
  if (shouldSkipBotTracking("trackAppointmentClick")) return;
  const clickData = normalizeClickTrackingData(input);

  // Carregar dados existentes
  const existing = loadBehaviorData();

  const currentClicks = existing?.interactions?.schedulingClicks || 0;
  const currentOrigins = existing?.interactions?.schedulingOrigins || [];
  const currentEvents = existing?.interactions?.schedulingEvents || [];
  const nextEvent: InteractionClickEvent = {
    origin: clickData.origin,
    label: clickData.label,
    elementType: clickData.elementType || "other",
    timestamp: Date.now(),
  };

  updateInteractions({
    schedulingClicks: currentClicks + 1,
    schedulingOrigins: [...currentOrigins, clickData.origin],
    schedulingEvents: [...currentEvents, nextEvent],
  });

  behaviorDebug("event:appointment", {
    origin: clickData.origin,
    label: clickData.label || "unknown",
    elementType: clickData.elementType || "other",
    total: currentClicks + 1,
  });
}

/**
 * Rastreia inscrição em newsletter
 */
export function trackNewsletter(email: string): void {
  if (typeof window === "undefined") return;
  if (shouldSkipBotTracking("trackNewsletter")) return;

  updateInteractions({
    newsletter: true,
    newsletterEmail: email,
  });

  behaviorDebug("event:newsletter", {
    hasEmail: Boolean(email),
    emailDomain: email.includes("@") ? email.split("@")[1] : "invalid",
  });
}
