/**
 * Meta Conversions API (CAPI) do CRM do escritório — eventos Lead e Schedule.
 * O pixel é `NEXT_PUBLIC_FB_PIXEL_ID`. Não é o dataset da landing do LegisPro
 * (`LEGISPRO_META_PIXEL_ID`) nem o pixel do site da LeadForge. O token fica
 * só no servidor e não serve o funil de contratação.
 *
 * PageView e ViewContent da landing são só do navegador, noutro dataset, então
 * não há evento em comum para deduplicar. `event_id` continua sendo enviado.
 * `event_source_url` passa por `sanitizeMetaEventUrl`: painel e documentos
 * saem inteiros; CPF, CNPJ, e-mail, token e dado jurídico saem da query.
 */

import { createHash } from "node:crypto";
import { LEGISPRO_META_PIXEL_ID } from "@/lib/landing/meta-consent";
import { getMetaCapiConfig } from "./meta-config";
import { sanitizeMetaEventUrl } from "./meta-event-url";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Meta espera só dígitos, com código do país, sem "+"/zeros à esquerda.
 * Heurística para número brasileiro: 10-11 dígitos locais (DDD + número)
 * ganham o "55" na frente; qualquer outro formato assume que já veio
 * completo (não inventa código de país para número estrangeiro). */
function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

/** Divisão simples nome/sobrenome — heurística, não uma verdade cadastral;
 * o matching da Meta é probabilístico, uma divisão imperfeita ainda ajuda
 * mais do que omitir o nome inteiro. */
function splitName(value: string): { first: string; last: string } {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

function hashField(
  value: string | null | undefined,
  normalize: (v: string) => string,
): string | undefined {
  if (!value) return undefined;
  const normalized = normalize(value);
  return normalized ? sha256(normalized) : undefined;
}

export interface CapiUserData {
  email?: string | null;
  phone?: string | null;
  name?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  /** Cookies `_fbc`/`_fbp` do navegador — melhoram o match; ausentes se o
   * Pixel nunca carregou (sem consentimento de marketing). */
  fbc?: string | null;
  fbp?: string | null;
}

export type CapiEventName = "Lead" | "Schedule";

export interface CapiEventInput {
  eventName: CapiEventName;
  /** Chave de idempotência/dedup exigida pela Meta — ex.: "lead-42". */
  eventId: string;
  eventTime?: number;
  eventSourceUrl?: string | null;
  user: CapiUserData;
}

interface CapiApiResponse {
  events_received?: number;
  fbtrace_id?: string;
  error?: { message?: string; code?: number };
}

function buildUserData(user: CapiUserData): Record<string, string> {
  const { first, last } = user.name
    ? splitName(user.name)
    : { first: "", last: "" };

  const data: Record<string, string> = {};
  const em = hashField(user.email, normalizeEmail);
  const ph = hashField(user.phone, normalizePhone);
  const fn = hashField(first, (v) => v.toLowerCase());
  const ln = hashField(last, (v) => v.toLowerCase());
  if (em) data.em = em;
  if (ph) data.ph = ph;
  if (fn) data.fn = fn;
  if (ln) data.ln = ln;
  if (user.ip) data.client_ip_address = user.ip;
  if (user.userAgent) data.client_user_agent = user.userAgent;
  if (user.fbc) data.fbc = user.fbc;
  if (user.fbp) data.fbp = user.fbp;
  return data;
}

/**
 * Envia um evento à Conversions API. NUNCA lança — retorna `false` se não
 * configurado, sem identificador de matching, ou se a chamada falhar (loga
 * o motivo via log estruturado, nunca o token).
 */
export async function sendCapiEvent(input: CapiEventInput): Promise<boolean> {
  const config = getMetaCapiConfig();
  if (!config) return false;
  // O dataset da landing não recebe lead de cliente do escritório.
  if (config.pixelId === LEGISPRO_META_PIXEL_ID) return false;

  const userData = buildUserData(input.user);
  // Sem nenhum identificador, a Meta rejeita — não vale a pena tentar.
  if (Object.keys(userData).length === 0) return false;

  const eventSourceUrl = sanitizeMetaEventUrl(input.eventSourceUrl);

  const body = {
    data: [
      {
        event_name: input.eventName,
        event_time: input.eventTime ?? Math.floor(Date.now() / 1000),
        event_id: input.eventId,
        action_source: "website",
        ...(eventSourceUrl ? { event_source_url: eventSourceUrl } : {}),
        user_data: userData,
      },
    ],
    ...(config.testEventCode ? { test_event_code: config.testEventCode } : {}),
  };

  try {
    const url = `https://graph.facebook.com/${config.graphVersion}/${config.pixelId}/events?access_token=${encodeURIComponent(config.accessToken)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // Feature-046.5: evento de conversão é acessório; não segura a ação.
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as CapiApiResponse;

    if (!res.ok || json.error) {
      console.error(
        JSON.stringify({
          event: "META_CAPI_EVENT_FAILED",
          eventName: input.eventName,
          httpStatus: res.status,
          message: json.error?.message ?? null,
        }),
      );
      return false;
    }

    console.log(
      JSON.stringify({
        event: "META_CAPI_EVENT_SENT",
        eventName: input.eventName,
        eventsReceived: json.events_received ?? 0,
        test: Boolean(config.testEventCode),
      }),
    );
    return true;
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "META_CAPI_EVENT_FAILED",
        eventName: input.eventName,
        message: err instanceof Error ? err.message : "Erro desconhecido",
      }),
    );
    return false;
  }
}
