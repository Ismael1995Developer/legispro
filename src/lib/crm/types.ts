/**
 * Tipos compartilhados do CRM de captação de leads.
 * O contrato de ingestão (`TrackRequest`) espelha o `UserBehaviorData` do cliente
 * (src/lib/behavior-tracker/storage-manager.ts), mas é validado e reprocessado no servidor.
 */

export type LeadTemperature = "cold" | "warm" | "hot";

export type LeadStatus =
  | "NOVO"
  | "EM_CONTATO"
  | "QUALIFICADO"
  | "GANHO"
  | "PERDIDO";

export const LEAD_STATUSES: LeadStatus[] = [
  "NOVO",
  "EM_CONTATO",
  "QUALIFICADO",
  "GANHO",
  "PERDIDO",
];

/* ---------- Espelho do estado do cliente (subset relevante) ---------- */

export interface TrackVisit {
  page: string;
  timeOnPage: number; // segundos
  scrollDepth: number; // 0-100
  clicks: number;
  timestamp: number; // epoch ms (cliente)
}

export interface TrackClickEvent {
  origin: string;
  label?: string;
  elementType?: string;
  timestamp: number; // epoch ms (cliente)
}

export interface TrackInteractions {
  calculatorUsed: boolean;
  assistantUsed: boolean;
  assistantFlow?: string[];
  whatsappClicks: number;
  whatsappOrigins?: string[];
  whatsappEvents?: TrackClickEvent[];
  schedulingClicks: number;
  schedulingOrigins?: string[];
  schedulingEvents?: TrackClickEvent[];
  newsletter: boolean;
  newsletterEmail?: string;
}

export interface TrackProvidedData {
  name?: string;
  email?: string;
  phone?: string;
  consent: boolean;
  consentTimestamp?: number;
}

export interface TrackSnapshot {
  firstVisit: number;
  lastVisit: number;
  visits: TrackVisit[];
  interactions: TrackInteractions;
  providedData: TrackProvidedData;
}

/** Dados declarados explicitamente (secretária virtual / formulários). */
export interface TrackDeclared {
  area?: string;
  intent?: "appointment" | "doubt";
  situation?: string;
  context?: string;
}

export type TrackSource = "passive" | "assistant" | "newsletter" | "form";

/** Toque de atribuição — mesmo shape para o primeiro (campos soltos, abaixo)
 * e o mais recente (`currentTouch`, usado para last-touch real). */
export interface TrackTouch {
  referrer?: string;
  utm?: Record<string, string>;
  landingPage?: string;
  capturedAt?: number;
}

/** Corpo aceito por POST /api/crm/track. */
export interface TrackRequest {
  trackingCode: string;
  consent?: boolean;
  source?: TrackSource;
  snapshot: TrackSnapshot;
  declared?: TrackDeclared;
  /** Cursor: o cliente envia apenas eventos com timestamp > este valor. */
  newEventsSince?: number;
  turnstileToken?: string;
  /** Origem da PRIMEIRA visita com sinal (imutável depois de definida). */
  firstReferrer?: string;
  landingPage?: string;
  utm?: Record<string, string>;
  /** Toque mais recente com sinal — alimenta o last-touch (Épico 30). */
  currentTouch?: TrackTouch;
  /** Consentimento de cookies de MARKETING (categoria própria do banner,
   * distinta de `consent` acima) — gate específico da Conversions API da
   * Meta. Reflete o estado atual, não "já consentiu alguma vez". */
  marketingConsent?: boolean;
  /** Cookies `_fbc`/`_fbp` do navegador (lidos direto, só existem quando o
   * Pixel da Meta já carregou) — melhoram o match dos eventos da CAPI. */
  fbc?: string;
  fbp?: string;
}
