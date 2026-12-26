/**
 * Atribuição dos cliques em Testar grátis e Assinar.
 *
 * O checkout da LeadForge (`GET /assinar?produto=erp_juridico`) descarta a
 * query além de produto, plano, ciclo e cupom. UTMs, fbclid, fbp e fbc reais
 * vão num cookie de sessão no domínio `.leadforgedigital.com.br`, só com
 * consentimento de marketing. O checkout ainda não lê esse cookie: quando
 * passar a ler, os eventos InitiateCheckout, CompleteRegistration e Purchase
 * devem ir ao dataset 1484249093573500. Purchase só depois do pagamento
 * approved, com value numérico, currency BRL e event_id da cobrança.
 * Este repositório envia o ViewContent; o checkout envia o resto.
 */

import {
  readCookie,
  readDocumentConsent,
  type MarketingConsent,
} from "./meta-consent";

export const META_ATTRIBUTION_COOKIE = "lp_meta_attr";

const AUTHORIZED_DOMAIN = "leadforgedigital.com.br";
const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "fbclid",
] as const;
const PLANS = new Set(["basic", "plus", "premium"]);
const CYCLES = new Set(["monthly", "yearly"]);
const FB_COOKIE = /^fb\.1\.\d{10,}\.[\w-]{1,180}$/;

export interface SubscribeInterest {
  plano: string;
  ciclo: string;
}

export interface AttributionContext {
  consent: MarketingConsent | null;
  search: string;
  fbp: string | null;
  fbc: string | null;
  hostname: string;
  nodeEnv: string;
  secure: boolean;
  fbq?: (...args: unknown[]) => void;
}

export function attributionCookieScope(
  hostname: string,
  nodeEnv: string,
): { write: boolean; domain: string | null } {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  const authorized =
    host === AUTHORIZED_DOMAIN || host.endsWith(`.${AUTHORIZED_DOMAIN}`);
  if (authorized) return { write: true, domain: `.${AUTHORIZED_DOMAIN}` };
  if (nodeEnv === "development") return { write: true, domain: null };
  return { write: false, domain: null };
}

function isSafeValue(value: string, max: number): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return false;
  if (trimmed.includes("@")) return false;
  if (/(cpf|cnpj|senha|password|bearer|documento|token)/i.test(trimmed)) {
    return false;
  }
  if (/\/painel(?:\/|$)|\/documentos(?:\/|$)/i.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 11 || digits.length === 14) return false;
  return true;
}

/** Só UTMs, fbclid e cookies `_fbp`/`_fbc` no formato da Meta. */
export function buildAttributionRecord(input: {
  search: string;
  fbp?: string | null;
  fbc?: string | null;
}): Record<string, string> {
  const raw = input.search.startsWith("?")
    ? input.search.slice(1)
    : input.search;
  const params = new URLSearchParams(raw);
  const record: Record<string, string> = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key);
    if (!value || !isSafeValue(value, key === "fbclid" ? 200 : 80)) continue;
    record[key] = value.trim();
  }
  if (input.fbp && FB_COOKIE.test(input.fbp)) record.fbp = input.fbp;
  if (input.fbc && FB_COOKIE.test(input.fbc)) record.fbc = input.fbc;
  return record;
}

export function attributionSetCookie(
  record: Record<string, string>,
  scope: { write: boolean; domain: string | null },
  secure: boolean,
): string | null {
  if (!scope.write || Object.keys(record).length === 0) return null;
  const value = encodeURIComponent(JSON.stringify(record));
  const domain = scope.domain ? `; Domain=${scope.domain}` : "";
  const secureAttr = secure ? "; Secure" : "";
  return `${META_ATTRIBUTION_COOKIE}=${value}; Path=/; SameSite=Lax${domain}${secureAttr}`;
}

const CAMPAIGN_KEYS = UTM_KEYS.filter((key) => key.startsWith("utm_"));

/**
 * Repete no link as UTMs do endereço atual, com o mesmo filtro do cookie. Não
 * grava nada no navegador. Aceita URL absoluta ou caminho interno.
 */
export function withCampaignParams(href: string, search: string): string {
  const record = buildAttributionRecord({ search });
  const present = CAMPAIGN_KEYS.filter((key) => record[key]);
  if (present.length === 0) return href;
  const internal = href.startsWith("/");
  const url = new URL(href, "https://interno.invalid");
  for (const key of present) url.searchParams.set(key, record[key]!);
  return internal ? `${url.pathname}${url.search}${url.hash}` : url.toString();
}

/** Tempo para o hit sair antes da troca de domínio. Clique modificado não espera. */
export const SUBSCRIBE_NAVIGATION_DELAY_MS = 300;

/**
 * O clique primário espera o Pixel. Nova aba, meio, Ctrl, Cmd e Shift abrem
 * na hora: o navegador já trata esses gestos e um atraso atrapalha.
 */
export function shouldDelaySubscribeNavigation(input: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  target: string | null;
}): boolean {
  if (input.target === "_blank") return false;
  if (input.button !== 0) return false;
  if (input.metaKey || input.ctrlKey || input.shiftKey) return false;
  return true;
}

/** Interesse no plano. Sem value e sem currency: não é receita nem Purchase. */
export function buildViewContentParams(
  input: SubscribeInterest,
): Record<string, string> | null {
  if (!PLANS.has(input.plano) || !CYCLES.has(input.ciclo)) return null;
  return {
    content_name: input.plano,
    content_category: input.ciclo,
  };
}

export function applySubscribeInterest(
  input: SubscribeInterest,
  ctx: AttributionContext,
): {
  cookie: string | null;
  tracked: boolean;
  params: Record<string, string> | null;
  eventId: string | null;
} {
  const params = buildViewContentParams(input);
  if (ctx.consent !== "granted" || !params) {
    return { cookie: null, tracked: false, params: null, eventId: null };
  }
  const cookie = attributionSetCookie(
    buildAttributionRecord({
      search: ctx.search,
      fbp: ctx.fbp,
      fbc: ctx.fbc,
    }),
    attributionCookieScope(ctx.hostname, ctx.nodeEnv),
    ctx.secure,
  );
  const eventId = globalThis.crypto.randomUUID();
  ctx.fbq?.("track", "ViewContent", params, { eventID: eventId });
  return { cookie, tracked: true, params, eventId };
}

/** Guarda a atribuição no clique do teste. Só com o marketing aceito. */
export function persistLandingAttribution(): void {
  if (typeof window === "undefined" || readDocumentConsent() !== "granted") {
    return;
  }
  const cookie = attributionSetCookie(
    buildAttributionRecord({
      search: window.location.search,
      fbp: readCookie(document.cookie, "_fbp"),
      fbc: readCookie(document.cookie, "_fbc"),
    }),
    attributionCookieScope(
      window.location.hostname,
      process.env.NODE_ENV ?? "production",
    ),
    window.location.protocol === "https:",
  );
  if (cookie) document.cookie = cookie;
}

/** Clique em Assinar no navegador. Devolve se o ViewContent saiu. */
export function trackLandingSubscribe(input: SubscribeInterest): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  const result = applySubscribeInterest(input, {
    consent: readDocumentConsent(),
    search: window.location.search,
    fbp: readCookie(document.cookie, "_fbp"),
    fbc: readCookie(document.cookie, "_fbc"),
    hostname: window.location.hostname,
    nodeEnv: process.env.NODE_ENV ?? "production",
    secure: window.location.protocol === "https:",
    fbq: window.fbq,
  });
  if (result.cookie) document.cookie = result.cookie;
  return result.tracked;
}
