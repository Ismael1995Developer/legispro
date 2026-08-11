/**
 * Sincronização do estado comportamental (cliente → servidor/CRM).
 *
 * Estratégia: debounce de 5s após mudanças + flush garantido ao sair da página
 * via navigator.sendBeacon (visibilitychange/pagehide). Roda EM PARALELO ao
 * disparo de e-mail legado — não o substitui (a remoção é a Fase 4).
 *
 * Um cursor em localStorage (`crm-sync-cursor`) faz com que apenas eventos novos
 * sejam reenviados; os agregados do lead são recalculados a cada sync no servidor.
 */

import { loadBehaviorData } from "./storage-manager";
import { getOrCreateUserId } from "./uuid-manager";
import { shouldIgnoreTrackingSession } from "./client-bot-guard";
import { COOKIE_CONSENT_STORAGE_KEY } from "@/hooks/useCookieConsent";
import type { TrackDeclared, TrackRequest, TrackSource } from "@/lib/crm/types";

const ENDPOINT = "/api/crm/track";
const CURSOR_KEY = "crm-sync-cursor";
const DEBOUNCE_MS = 5000;

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let listenersBound = false;

interface SyncExtras {
  source?: TrackSource;
  declared?: TrackDeclared;
}

function getCursor(): number {
  try {
    return Number(localStorage.getItem(CURSOR_KEY)) || 0;
  } catch {
    return 0;
  }
}

function setCursor(ts: number): void {
  try {
    localStorage.setItem(CURSOR_KEY, String(ts));
  } catch {
    // no-op
  }
}

/** Lê a categoria "marketing" do banner de cookies direto do localStorage —
 * mesma chave que `useCookieConsent` usa, sem precisar de um hook React
 * (este módulo não é um componente). Reflete sempre o estado ATUAL. */
function readMarketingConsent(): boolean {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { marketing?: boolean };
    return Boolean(parsed.marketing);
  } catch {
    return false;
  }
}

/** Cookies `_fbc`/`_fbp` só existem quando o Pixel da Meta já carregou
 * (consentimento de marketing concedido) — ausência é normal, não erro. */
function readCookie(name: string): string | undefined {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

function buildRequest(extras?: SyncExtras): TrackRequest | null {
  const data = loadBehaviorData();
  if (!data) return null;

  return {
    trackingCode: getOrCreateUserId(),
    consent: data.providedData.consent,
    source: extras?.source ?? "passive",
    snapshot: {
      firstVisit: data.firstVisit,
      lastVisit: data.lastVisit,
      visits: data.visits,
      interactions: data.interactions,
      providedData: data.providedData,
    },
    declared: extras?.declared,
    newEventsSince: getCursor(),
    firstReferrer: data.firstTouch?.referrer,
    utm: data.firstTouch?.utm,
    landingPage: data.firstTouch?.landingPage ?? data.visits[0]?.page,
    currentTouch: data.currentTouch
      ? {
          referrer: data.currentTouch.referrer,
          utm: data.currentTouch.utm,
          landingPage: data.currentTouch.landingPage,
          capturedAt: data.currentTouch.capturedAt,
        }
      : undefined,
    marketingConsent: readMarketingConsent(),
    fbc: readCookie("_fbc"),
    fbp: readCookie("_fbp"),
  };
}

/** Agenda um sync com debounce (cancela o anterior). */
export function scheduleCrmSync(extras?: SyncExtras): void {
  if (typeof window === "undefined") return;
  if (shouldIgnoreTrackingSession()) return;

  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    void flushCrmSync(extras);
  }, DEBOUNCE_MS);
}

/** Envia imediatamente via fetch (keepalive). Usado pelo debounce. */
export async function flushCrmSync(extras?: SyncExtras): Promise<void> {
  if (typeof window === "undefined") return;
  if (shouldIgnoreTrackingSession()) return;

  const payload = buildRequest(extras);
  if (!payload) return;

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    });
    if (res.ok) setCursor(Date.now());
  } catch {
    // silencioso: sync é best-effort
  }
}

/** Flush síncrono ao sair da página (sendBeacon, com fallback para fetch). */
function beaconFlush(): void {
  if (typeof window === "undefined") return;
  if (shouldIgnoreTrackingSession()) return;

  const payload = buildRequest();
  if (!payload) return;

  if (typeof navigator !== "undefined" && navigator.sendBeacon) {
    try {
      const blob = new Blob([JSON.stringify(payload)], {
        type: "application/json",
      });
      if (navigator.sendBeacon(ENDPOINT, blob)) {
        setCursor(Date.now());
        return;
      }
    } catch {
      // cai no fallback
    }
  }

  void flushCrmSync();
}

/** Liga os listeners de saída de página uma única vez. */
export function bindCrmSyncFlush(): void {
  if (typeof window === "undefined" || listenersBound) return;
  listenersBound = true;

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") beaconFlush();
  });
  window.addEventListener("pagehide", beaconFlush);
}
