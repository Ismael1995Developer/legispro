/**
 * Ingestão pública do CRM — POST /api/crm/track
 *
 * Recebe o snapshot de comportamento do cliente (+ dados declarados), revalida
 * tudo no servidor, RECALCULA o score (nunca confia no número do cliente),
 * marca bots e faz upsert do Lead por trackingCode.
 *
 * Bots são registrados (isBot), não descartados. Payload malformado → 400.
 */

import { NextRequest, NextResponse } from "next/server";
import {
  ingestLead,
  withdrawMarketingConsent,
} from "@/lib/crm/lead-repository";
import {
  getClientIp,
  isRateLimited as isRateLimitedCentral,
} from "@/lib/rate-limit";
import { assessTrackRequest } from "@/lib/crm/bot-guard";
import { requiresTurnstile, verifyTurnstile } from "@/lib/security/turnstile";
import {
  PUBLIC_UNAVAILABLE_MESSAGE,
  resolvePublicTenant,
  PublicTenantResolutionError,
} from "@/lib/tenant/public-resolution";
import type {
  TrackClickEvent,
  TrackRequest,
  TrackSnapshot,
  TrackTouch,
} from "@/lib/crm/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 40; // sync é frequente; janela generosa por IP

// SEC-004: IP pelo contrato com o proxy e limitador central (memória com
// teto). Antes, cópia local que confiava no X-Forwarded-For do cliente.
function isRateLimited(ip: string) {
  return isRateLimitedCentral(
    `crm-track:${ip}`,
    RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_MAX,
  );
}

function clamp(value: unknown, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

const UTM_ALLOWED_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gclid",
  "fbclid",
];
const MAX_FIELD_LEN = 500;

function truncate(value: string): string {
  return value.slice(0, MAX_FIELD_LEN);
}

/** Endpoint público — nunca confia em UTM/referrer crus do cliente:
 * allowlist de chaves conhecidas + limite de tamanho por valor. */
function sanitizeUtm(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const key of UTM_ALLOWED_KEYS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim()) {
      out[key] = truncate(value.trim());
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function sanitizeTouch(raw: unknown): TrackTouch | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const touch: TrackTouch = {
    referrer: typeof r.referrer === "string" ? truncate(r.referrer) : undefined,
    utm: sanitizeUtm(r.utm),
    landingPage:
      typeof r.landingPage === "string" ? truncate(r.landingPage) : undefined,
    capturedAt: Number(r.capturedAt) || undefined,
  };
  return touch.referrer || touch.utm || touch.landingPage ? touch : undefined;
}

/** Coage/limita o snapshot recebido para um shape seguro antes de persistir. */
function normalizeSnapshot(raw: unknown): TrackSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  const visitsRaw = r.visits;
  if (!Array.isArray(visitsRaw)) return null;

  const interactions = (r.interactions ?? {}) as Record<string, unknown>;
  const providedData = (r.providedData ?? {}) as Record<string, unknown>;

  return {
    firstVisit: Number(r.firstVisit) || Date.now(),
    lastVisit: Number(r.lastVisit) || Date.now(),
    visits: visitsRaw
      .map((item) => {
        const v = (item ?? {}) as Record<string, unknown>;
        return {
          page: String(v.page ?? ""),
          timeOnPage: clamp(v.timeOnPage, 0, 43200),
          scrollDepth: clamp(v.scrollDepth, 0, 100),
          clicks: clamp(v.clicks, 0, 1000),
          timestamp: Number(v.timestamp) || Date.now(),
        };
      })
      .filter((v) => v.page),
    interactions: {
      calculatorUsed: Boolean(interactions.calculatorUsed),
      assistantUsed: Boolean(interactions.assistantUsed),
      assistantFlow: Array.isArray(interactions.assistantFlow)
        ? interactions.assistantFlow.map(String)
        : undefined,
      whatsappClicks: clamp(interactions.whatsappClicks, 0, 1000),
      whatsappEvents: Array.isArray(interactions.whatsappEvents)
        ? (interactions.whatsappEvents as TrackClickEvent[])
        : undefined,
      schedulingClicks: clamp(interactions.schedulingClicks, 0, 1000),
      schedulingEvents: Array.isArray(interactions.schedulingEvents)
        ? (interactions.schedulingEvents as TrackClickEvent[])
        : undefined,
      newsletter: Boolean(interactions.newsletter),
      newsletterEmail:
        typeof interactions.newsletterEmail === "string"
          ? interactions.newsletterEmail
          : undefined,
    },
    providedData: {
      name:
        typeof providedData.name === "string" ? providedData.name : undefined,
      email:
        typeof providedData.email === "string" ? providedData.email : undefined,
      phone:
        typeof providedData.phone === "string" ? providedData.phone : undefined,
      consent: Boolean(providedData.consent),
      consentTimestamp: Number(providedData.consentTimestamp) || undefined,
    },
  };
}

export async function POST(request: NextRequest) {
  try {
    const tenant = await resolvePublicTenant(request);

    if (isRateLimited(getClientIp(request))) {
      return NextResponse.json(
        { ok: false, error: "RATE_LIMIT_EXCEEDED" },
        { status: 429 },
      );
    }

    const raw = (await request.json().catch(() => null)) as TrackRequest | null;

    const trackingCode =
      typeof raw?.trackingCode === "string" ? raw.trackingCode.trim() : "";
    if (!trackingCode || !raw?.snapshot) {
      return NextResponse.json(
        { ok: false, error: "INVALID_DATA" },
        { status: 400 },
      );
    }

    const assessment = assessTrackRequest(request, raw);
    if (assessment.hardInvalid) {
      return NextResponse.json(
        { ok: false, error: "INVALID_PAYLOAD" },
        { status: 400 },
      );
    }

    // Turnstile só é exigido quando a requisição grava dados pessoais
    // (assistente/formulário/newsletter). Sync passivo usa só heurística.
    if (requiresTurnstile(raw.source)) {
      const verdict = await verifyTurnstile(
        raw.turnstileToken,
        getClientIp(request),
      );
      if (!verdict.success) {
        return NextResponse.json(
          { ok: false, error: "TURNSTILE_FAILED" },
          { status: 403 },
        );
      }
    }

    // A5.6: em somente leitura o site não cria nem enriquece contato. Só vale
    // retirar o consentimento de marketing, que é direito do visitante (LGPD).
    if (tenant.readOnly) {
      if (raw.marketingConsent === false) {
        await withdrawMarketingConsent(tenant.tenantId, trackingCode);
      }
      if (!requiresTurnstile(raw.source)) {
        return NextResponse.json({ ok: true, ignored: "UNAVAILABLE" });
      }
      return NextResponse.json(
        {
          ok: false,
          error: "UNAVAILABLE",
          message: PUBLIC_UNAVAILABLE_MESSAGE,
        },
        { status: 403 },
      );
    }

    const snapshot = normalizeSnapshot(raw.snapshot);
    if (!snapshot) {
      return NextResponse.json(
        { ok: false, error: "INVALID_SNAPSHOT" },
        { status: 400 },
      );
    }

    const result = await ingestLead({
      request: {
        ...raw,
        trackingCode,
        snapshot,
        firstReferrer:
          typeof raw.firstReferrer === "string"
            ? truncate(raw.firstReferrer)
            : undefined,
        utm: sanitizeUtm(raw.utm),
        landingPage:
          typeof raw.landingPage === "string"
            ? truncate(raw.landingPage)
            : undefined,
        currentTouch: sanitizeTouch(raw.currentTouch),
        marketingConsent: Boolean(raw.marketingConsent),
        fbc: typeof raw.fbc === "string" ? truncate(raw.fbc) : undefined,
        fbp: typeof raw.fbp === "string" ? truncate(raw.fbp) : undefined,
      },
      isBot: assessment.isBot,
      botScore: assessment.botScore,
      tenantId: tenant.tenantId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
    });

    return NextResponse.json({
      ok: true,
      temperature: result.temperature,
      score: result.score,
    });
  } catch (error) {
    if (error instanceof PublicTenantResolutionError) {
      return NextResponse.json(
        { ok: false, error: "UNKNOWN_SITE" },
        { status: error.status },
      );
    }
    console.error("[crm/track] erro na ingestão:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
