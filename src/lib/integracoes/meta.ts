/**
 * Cliente cru da Meta Marketing API / Ads Insights API (REST, sem SDK —
 * mesmo estilo de `./google.ts`). Só LEITURA (`ads_read`): contas,
 * campanhas, ad sets, ads e insights. Nenhuma chamada de escrita/gestão de
 * campanha existe aqui de propósito (Épico 05 — least privilege).
 *
 * Responsabilidade desta camada: HTTP + paginação + retry/backoff + rate
 * limit + classificação de erro. Normalização para os tipos de domínio fica
 * em `src/lib/marketing/meta-mapper.ts`; orquestração de sync fica em
 * `src/lib/marketing/meta-sync.ts`.
 */

import { getMetaConfig, type MetaConfig } from "./meta-config";

const GRAPH_HOST = "https://graph.facebook.com";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RETRIES = 3;
const RETRY_BASE_MS = 500;

/* ------------------------------- health ---------------------------------- */

export type MetaHealthStatus =
  | "CONNECTED"
  | "INVALID_TOKEN"
  | "TOKEN_EXPIRED"
  | "MISSING_PERMISSION"
  | "ACCOUNT_NOT_FOUND"
  | "RATE_LIMITED"
  | "CONFIGURATION_ERROR"
  | "UNKNOWN_ERROR";

export interface MetaGraphErrorBody {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  fbtrace_id?: string;
}

/** Erro tipado — nunca carrega o token (só a mensagem que a Meta devolveu,
 * que por si só não inclui segredos). */
export class MetaApiError extends Error {
  constructor(
    message: string,
    public status: MetaHealthStatus,
    public httpStatus?: number,
  ) {
    super(message);
  }
}

/** Classifica o erro cru da Meta na taxonomia do health check (Épico 06).
 * Best-effort: os códigos abaixo são os documentados publicamente pela Meta
 * para OAuth/rate-limit; não há garantia de cobertura de 100% dos casos —
 * o que não bate em nada específico cai em UNKNOWN_ERROR (Épico 62: não
 * prometer certeza que não temos). */
function classifyGraphError(
  body: MetaGraphErrorBody | undefined,
  httpStatus: number,
): MetaHealthStatus {
  const code = body?.code;
  const subcode = body?.error_subcode;
  const message = (body?.message ?? "").toLowerCase();

  // Rate limit: códigos documentados da Meta (application/user/page/custom).
  if (code === 4 || code === 17 || code === 32 || code === 613) {
    return "RATE_LIMITED";
  }
  if (httpStatus === 429) return "RATE_LIMITED";

  // OAuthException — token ausente/inválido/expirado.
  if (code === 190) {
    if ([463, 467, 460, 464].includes(subcode ?? -1)) return "TOKEN_EXPIRED";
    return "INVALID_TOKEN";
  }
  if (message.includes("expired")) return "TOKEN_EXPIRED";
  if (message.includes("access token") || message.includes("authenticate")) {
    return "INVALID_TOKEN";
  }

  // Permissão insuficiente para o recurso pedido.
  if (code === 10 || code === 200 || message.includes("permission")) {
    return "MISSING_PERMISSION";
  }

  // Conta/objeto inexistente ou inacessível com este token.
  if (
    code === 100 &&
    (message.includes("does not exist") ||
      message.includes("nonexisting field") ||
      message.includes("cannot be loaded"))
  ) {
    return "ACCOUNT_NOT_FOUND";
  }
  if (httpStatus === 404) return "ACCOUNT_NOT_FOUND";

  return "UNKNOWN_ERROR";
}

function isRetryable(status: MetaHealthStatus, httpStatus: number): boolean {
  if (status === "RATE_LIMITED") return true;
  if (httpStatus >= 500) return true;
  return false;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/* ------------------------------- fetch cru -------------------------------- */

/**
 * GET cru contra o Graph API, com timeout + retry/backoff exponencial nos
 * casos retryable (rate limit / 5xx). NUNCA loga o access_token — nem em
 * erro, nem em debug (Épico 04/59).
 */
export async function metaGraphGet<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  config: MetaConfig,
): Promise<T> {
  const url = new URL(
    `${GRAPH_HOST}/${config.graphVersion}/${path.replace(/^\//, "")}`,
  );
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  url.searchParams.set("access_token", config.accessToken);

  let attempt = 0;
  for (;;) {
    let res: Response;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      res = await fetch(url.toString(), { signal: controller.signal });
    } catch (err) {
      clearTimeout(timer);
      // Falha de rede/timeout — retryable como um 5xx.
      if (attempt < MAX_RETRIES) {
        await sleep(RETRY_BASE_MS * 2 ** attempt);
        attempt++;
        continue;
      }
      throw new MetaApiError(
        err instanceof Error ? err.message : "Falha de rede ao chamar a Meta",
        "UNKNOWN_ERROR",
      );
    }
    clearTimeout(timer);

    const json = (await res.json().catch(() => ({}))) as {
      error?: MetaGraphErrorBody;
    } & T;

    if (res.ok && !json.error) return json;

    const classification = classifyGraphError(json.error, res.status);
    if (isRetryable(classification, res.status) && attempt < MAX_RETRIES) {
      await sleep(RETRY_BASE_MS * 2 ** attempt);
      attempt++;
      continue;
    }

    throw new MetaApiError(
      json.error?.message ?? `Erro HTTP ${res.status} ao chamar a Meta`,
      classification,
      res.status,
    );
  }
}

/* ------------------------------- paginação -------------------------------- */

interface GraphPage<T> {
  data: T[];
  paging?: { cursors?: { after?: string }; next?: string };
}

/**
 * Busca todas as páginas de uma listagem (Épico 18). Não assume página
 * única; respeita `paging.next`. Teto de segurança (`maxPages`) evita loop
 * indefinido numa conta com volume atípico — mesmo padrão do
 * `getUpcomingGoogleEvents` em google.ts.
 */
export async function fetchAllPages<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  config: MetaConfig,
  maxPages = 20,
): Promise<T[]> {
  const items: T[] = [];
  let page = await metaGraphGet<GraphPage<T>>(path, params, config);
  items.push(...page.data);

  let count = 1;
  while (page.paging?.next && count < maxPages) {
    const nextUrl: string = page.paging.next;
    let attempt = 0;
    for (;;) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(nextUrl, {
          signal: controller.signal,
        });
        clearTimeout(timer);
        const json = (await res.json().catch(() => ({}))) as GraphPage<T> & {
          error?: MetaGraphErrorBody;
        };
        if (!res.ok || json.error) {
          const classification = classifyGraphError(json.error, res.status);
          if (
            isRetryable(classification, res.status) &&
            attempt < MAX_RETRIES
          ) {
            await sleep(RETRY_BASE_MS * 2 ** attempt);
            attempt++;
            continue;
          }
          throw new MetaApiError(
            json.error?.message ?? `Erro HTTP ${res.status} na paginação`,
            classification,
            res.status,
          );
        }
        page = json;
        break;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof MetaApiError) throw err;
        if (attempt < MAX_RETRIES) {
          await sleep(RETRY_BASE_MS * 2 ** attempt);
          attempt++;
          continue;
        }
        throw new MetaApiError(
          err instanceof Error ? err.message : "Falha de rede na paginação",
          "UNKNOWN_ERROR",
        );
      }
    }
    items.push(...page.data);
    count++;
  }
  return items;
}

/* ------------------------------- health check ------------------------------ */

export interface MetaHealthResult {
  status: MetaHealthStatus;
  account?: { id: string; name: string; currency: string; timezone: string };
  message?: string;
}

/** GET /act_{id}?fields=id,name,currency,timezone_name — a chamada mais
 * barata que confirma token + permissão + conta de uma vez (Épico 06). */
export async function checkMetaHealth(): Promise<MetaHealthResult> {
  const config = getMetaConfig();
  if (!config) {
    return {
      status: "CONFIGURATION_ERROR",
      message: "Variáveis de ambiente da Meta não configuradas.",
    };
  }

  try {
    const account = await metaGraphGet<{
      id: string;
      name?: string;
      currency?: string;
      timezone_name?: string;
    }>(
      `act_${config.adAccountId}`,
      { fields: "id,name,currency,timezone_name" },
      config,
    );

    return {
      status: "CONNECTED",
      account: {
        id: account.id,
        name: account.name ?? "—",
        currency: account.currency ?? "—",
        timezone: account.timezone_name ?? "—",
      },
    };
  } catch (err) {
    if (err instanceof MetaApiError) {
      return { status: err.status, message: err.message };
    }
    return {
      status: "UNKNOWN_ERROR",
      message: err instanceof Error ? err.message : "Erro desconhecido",
    };
  }
}

/* --------------------------- normalização de actions ----------------------- */

export interface MetaActionEntry {
  action_type: string;
  value: string;
}

/** Épico 13: nunca assumir `actions[0]` como um tipo específico — busca
 * explícita por `action_type`. Centraliza o parsing num único lugar. */
export function getActionValue(
  actions: MetaActionEntry[] | undefined,
  actionType: string,
): number {
  if (!Array.isArray(actions)) return 0;
  const entry = actions.find((a) => a.action_type === actionType);
  return entry ? Number(entry.value) || 0 : 0;
}

// Tipos de action que a Meta usa para representar um lead (formulário nativo
// ou conversão de site/pixel equiparada a lead). Ordem = prioridade: o
// primeiro que aparecer é usado, para não somar a mesma conversão relatada
// sob dois rótulos diferentes (ex.: "lead" e "onsite_conversion.lead_grouped"
// podem coexistir referindo-se ao mesmo evento).
const LEAD_ACTION_TYPES = [
  "lead",
  "onsite_conversion.lead_grouped",
  "offsite_conversion.fb_pixel_lead",
  "leadgen_grouped",
];

/** Melhor estimativa de "leads" reportados pela própria Meta — só para o
 * indicador de paridade/transparência (Épico 61/62); CPL/CAC/ROAS reais
 * usam o CRM, nunca este número. */
export function getMetaReportedLeads(
  actions: MetaActionEntry[] | undefined,
): number {
  if (!Array.isArray(actions)) return 0;
  for (const type of LEAD_ACTION_TYPES) {
    const value = getActionValue(actions, type);
    if (value > 0) return value;
  }
  return 0;
}

/* ------------------------------- catálogo --------------------------------- */
/* Contas/campanhas/ad sets/ads são buscados no nível da CONTA, um recurso
 * por vez (não por campanha/ad set individualmente) — evita N+1 contra a
 * própria Meta (mesmo princípio do Épico 46, aplicado à API externa). */

export interface MetaAccountRaw {
  id: string;
  name?: string;
  currency?: string;
  timezone_name?: string;
  account_status?: number;
}

export async function fetchMetaAccount(
  config: MetaConfig,
): Promise<MetaAccountRaw> {
  return metaGraphGet<MetaAccountRaw>(
    `act_${config.adAccountId}`,
    { fields: "id,name,currency,timezone_name,account_status" },
    config,
  );
}

export interface MetaCampaignRaw {
  id: string;
  name: string;
  objective?: string;
  status?: string;
  effective_status?: string;
  created_time?: string;
  start_time?: string;
  stop_time?: string;
}

export async function fetchMetaCampaigns(
  config: MetaConfig,
): Promise<MetaCampaignRaw[]> {
  return fetchAllPages<MetaCampaignRaw>(
    `act_${config.adAccountId}/campaigns`,
    {
      fields:
        "id,name,objective,status,effective_status,created_time,start_time,stop_time",
      limit: 100,
    },
    config,
  );
}

export interface MetaAdSetRaw {
  id: string;
  campaign_id: string;
  name: string;
  status?: string;
  effective_status?: string;
  optimization_goal?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  start_time?: string;
  end_time?: string;
}

export async function fetchMetaAdSets(
  config: MetaConfig,
): Promise<MetaAdSetRaw[]> {
  return fetchAllPages<MetaAdSetRaw>(
    `act_${config.adAccountId}/adsets`,
    {
      fields:
        "id,campaign_id,name,status,effective_status,optimization_goal,daily_budget,lifetime_budget,start_time,end_time",
      limit: 100,
    },
    config,
  );
}

export interface MetaAdRaw {
  id: string;
  campaign_id: string;
  adset_id: string;
  name: string;
  status?: string;
  effective_status?: string;
  created_time?: string;
}

export async function fetchMetaAds(config: MetaConfig): Promise<MetaAdRaw[]> {
  return fetchAllPages<MetaAdRaw>(
    `act_${config.adAccountId}/ads`,
    {
      fields:
        "id,campaign_id,adset_id,name,status,effective_status,created_time",
      limit: 100,
    },
    config,
  );
}

/* ------------------------------- insights ---------------------------------- */

export type MetaInsightsLevel = "account" | "campaign" | "adset" | "ad";

export interface MetaInsightRaw {
  campaign_id?: string;
  adset_id?: string;
  ad_id?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  actions?: MetaActionEntry[];
  date_start: string;
  date_stop: string;
}

const INSIGHT_FIELDS =
  "campaign_id,adset_id,ad_id,spend,impressions,reach,clicks,actions,date_start,date_stop";

/**
 * Insights no nível da CONTA, granularidade diária (Épico 14: histórico por
 * período, não só o total acumulado). `time_increment=1` faz a Meta devolver
 * uma linha por campanha por dia dentro do intervalo — é isso que alimenta
 * `MarketingCampaignInsight`.
 */
export async function fetchMetaAccountInsightsDaily(
  config: MetaConfig,
  since: string, // YYYY-MM-DD
  until: string, // YYYY-MM-DD
): Promise<MetaInsightRaw[]> {
  return fetchAllPages<MetaInsightRaw>(
    `act_${config.adAccountId}/insights`,
    {
      level: "campaign",
      time_increment: 1,
      time_range: JSON.stringify({ since, until }),
      fields: INSIGHT_FIELDS,
      limit: 200,
    },
    config,
    // Até 90 dias x múltiplas campanhas pode passar de 200 linhas/página —
    // teto mais alto que o padrão só para insights (catálogo usa o default).
    50,
  );
}

/**
 * Insights de UMA campanha, aberto por ad set ou ad (Épico 27 — drill-down
 * sob demanda, não persistido). Sem `time_increment`: um total por
 * ad set/ad no período pedido, não uma série diária.
 */
export async function fetchMetaCampaignInsightsByLevel(
  config: MetaConfig,
  campaignId: string,
  level: "adset" | "ad",
  since: string,
  until: string,
): Promise<MetaInsightRaw[]> {
  return fetchAllPages<MetaInsightRaw>(
    `${campaignId}/insights`,
    {
      level,
      time_range: JSON.stringify({ since, until }),
      fields: INSIGHT_FIELDS,
      limit: 100,
    },
    config,
  );
}
