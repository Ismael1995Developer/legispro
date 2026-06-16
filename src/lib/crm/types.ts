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
  /** Origem da sessão (1º referrer / landing), opcionais. */
  firstReferrer?: string;
  landingPage?: string;
  utm?: Record<string, string>;
}
