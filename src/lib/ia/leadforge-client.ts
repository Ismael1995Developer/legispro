/**
 * Cliente da ponte Legispro → LeadForge para a IA (Feature-027.5).
 *
 * A IA mora na LeadForge (catálogo de modelos, saldo, termos, roteador). O
 * Legispro só pede uma TAREFA da lista fechada para o escritório (slug
 * `org-<id>`), autenticado por `x-platform-secret` (LEGISPRO_PLATFORM_SECRET).
 * O texto vai na requisição e não é gravado nem logado aqui.
 */

export const IA_TASKS = [
  "resumo_publicacao",
  "corrigir_texto",
  "preencher_cadastro",
] as const;
export type IaTask = (typeof IA_TASKS)[number];

export interface IaBridgeConfig {
  baseUrl: string;
  secret: string;
}

/** Sem `LEADFORGE_BRIDGE_URL` e segredo, a IA aparece como indisponível. */
export function readIaBridgeConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): IaBridgeConfig | null {
  const baseUrl = env.LEADFORGE_BRIDGE_URL?.trim().replace(/\/+$/, "");
  const secret = env.LEGISPRO_PLATFORM_SECRET?.trim();
  if (!baseUrl || !secret || !/^https?:\/\//i.test(baseUrl)) return null;
  return { baseUrl, secret };
}

export interface IaModel {
  id: string;
  label: string;
  inputCentsPerMTok: number;
  outputCentsPerMTok: number;
}

export interface IaStatus {
  enabled: boolean;
  termsAccepted: boolean;
  balanceCents: number;
  models: IaModel[];
}

export interface IaRunResult {
  task: IaTask;
  model: { id: string; label: string };
  output: string;
  cadastro?: Record<string, string>;
  tokens: { input: number; output: number };
  costCents: number;
  balanceCents: number;
}

export type IaBridgeResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      /** Feature-077: campo → mensagem, quando a LeadForge recusa (400). */
      fieldErrors?: Record<string, string>;
    };

const UNREACHABLE = {
  ok: false as const,
  status: 503,
  code: "UNREACHABLE",
  error: "A IA está indisponível agora.",
};

/** Só pares texto → texto (mensagens por campo); o resto é descartado. */
function stringRecord(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, string> = {};
  for (const [key, text] of Object.entries(value)) {
    if (typeof text === "string") out[key] = text.slice(0, 200);
  }
  return Object.keys(out).length > 0 ? out : null;
}

async function call<T>(
  config: IaBridgeConfig,
  path: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<IaBridgeResult<T>> {
  try {
    const res = await fetchImpl(`${config.baseUrl}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        "x-platform-secret": config.secret,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (res.ok) return { ok: true, data: body as T };
    const fieldErrors = stringRecord(body.fieldErrors);
    return {
      ok: false,
      status: res.status,
      code: typeof body.code === "string" ? body.code : "ERROR",
      error:
        typeof body.error === "string"
          ? body.error
          : "Não foi possível usar a IA agora.",
      ...(fieldErrors ? { fieldErrors } : {}),
    };
  } catch {
    return UNREACHABLE;
  }
}

export function fetchIaStatus(
  config: IaBridgeConfig,
  tenantSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<IaStatus>> {
  return call<IaStatus>(
    config,
    `/api/platform/legispro/ia?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "GET" },
    8_000,
    fetchImpl,
  );
}

export function runIaTask(
  config: IaBridgeConfig,
  input: {
    tenantSlug: string;
    task: IaTask;
    text: string;
    modelRef?: string | null;
    requestId: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<IaRunResult>> {
  return call<IaRunResult>(
    config,
    "/api/platform/legispro/ia",
    { method: "POST", body: JSON.stringify(input) },
    75_000,
    fetchImpl,
  );
}

/* ------------- Plano e extras (Feature-041, só leitura) ------------- */

export interface PlanoView {
  subscription: {
    packageCode: string;
    packageLabel: string;
    billingCycle: "monthly" | "yearly";
    status: string;
    currentPeriodEnd: string | null;
    pendingPackageLabel: string | null;
  } | null;
  addons: { label: string; status: string }[];
  nextCharge: { amountCents: number; dueAt: string } | null;
  invoices: {
    id: string;
    status: string;
    amountCents: number;
    currency: string;
    dueAt: string;
    periodStart: string;
    periodEnd: string;
    paidAt: string | null;
  }[];
}

export interface ExtrasView {
  upgrade: {
    kind: "package" | "yearly";
    targetLabel: string;
    cycle: "monthly" | "yearly";
    priceCents: number;
    savingsCents: number | null;
    highlights: string[];
    /** Caminho na LeadForge (`/conta/plano?...`). */
    path: string;
  } | null;
  addons: {
    key: string;
    label: string;
    summary: string | null;
    monthlyCents: number;
    yearlyCents: number | null;
  }[];
  services: { key: string; label: string; amountCents: number }[];
  /**
   * Preço de cada plano NA VERSÃO DO ESCRITÓRIO (a mesma que a cobrança usa).
   * Ausente = LeadForge antiga: a tela cai na oferta pública.
   */
  plans?: {
    code: "free" | "plus" | "premium";
    monthlyCents: number | null;
    yearlyCents: number | null;
  }[];
}

export function fetchPlanoView(
  config: IaBridgeConfig,
  tenantSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<PlanoView>> {
  return call<PlanoView>(
    config,
    `/api/platform/legispro/plano?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "GET" },
    8_000,
    fetchImpl,
  );
}

export function fetchExtrasView(
  config: IaBridgeConfig,
  tenantSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<ExtrasView>> {
  return call<ExtrasView>(
    config,
    `/api/platform/legispro/extras?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "GET" },
    8_000,
    fetchImpl,
  );
}

/* -------- Monitoramento SIJ: pedido estruturado (Feature-063 LeadForge) -------- */

/** Corpo v1 de `POST /api/platform/legispro/sij/v1/ativacoes`. Sem conteúdo
 * jurídico: escritório (slug na query), OAB, operação, prazo e retroativo. */
export interface SijActivationPayload {
  version: 1;
  requestId: number;
  idempotencyKey: string;
  operation: "ACTIVATE" | "DEACTIVATE";
  reason: string | null;
  oab: { uf: string; number: string; sijStatus: string };
  professionalName: string | null;
  retro: { kind: string; months: number; status: string } | null;
  slaDueAt: string;
  /** Só quando há usuário autenticado com e-mail válido; nunca vazio. */
  requester?: BridgeRequester;
}

export function postSijActivation(
  config: IaBridgeConfig,
  tenantSlug: string,
  input: SijActivationPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<{ created: boolean; ticketId?: string | null }>> {
  return call(
    config,
    `/api/platform/legispro/sij/v1/ativacoes?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "POST", body: JSON.stringify(input) },
    10_000,
    fetchImpl,
  );
}

/* -------- Suporte, sugestões e indicações (Feature-044) -------- */

export const SUPPORT_CATEGORIES = [
  "PROBLEM",
  "BILLING",
  "PLAN",
  "COUPON",
  "OTHER",
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const SUPPORT_CATEGORY_LABEL: Record<SupportCategory, string> = {
  PROBLEM: "Algo não está funcionando",
  BILLING: "Financeiro e cobranças",
  PLAN: "Planos e valores",
  COUPON: "Descontos e cupons",
  OTHER: "Outro assunto",
};

/** Quem abriu no LegisPro (vai na descrição do ticket, não vira usuário). */
export interface BridgeRequester {
  name: string;
  email: string;
}

export function postSupportRequest(
  config: IaBridgeConfig,
  tenantSlug: string,
  input: {
    category: SupportCategory;
    subject: string;
    description: string;
    idempotencyKey: string;
    requester: BridgeRequester;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<{ created: boolean; request: { id: string } }>> {
  return call(
    config,
    `/api/platform/legispro/suporte?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "POST", body: JSON.stringify(input) },
    10_000,
    fetchImpl,
  );
}

export function postIdea(
  config: IaBridgeConfig,
  tenantSlug: string,
  input: { title: string; description: string; requester: BridgeRequester },
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<{ id: string }>> {
  return call(
    config,
    `/api/platform/legispro/sugestoes?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "POST", body: JSON.stringify(input) },
    10_000,
    fetchImpl,
  );
}

export interface ReferralView {
  code: string;
  referred: number;
  converted: number;
  eligible: number;
  creditBalanceCents: number;
  rewardType: "SEATS" | "CREDIT_FIXED" | "CREDIT_PERCENT" | "DISCOUNT";
  /** Assentos, centavos ou pontos-base (1000 = 10%), conforme o tipo. */
  rewardAmount: number;
  rewardMonths: number | null;
  validationDays: number;
  /** Programa do LegisPro ligado na LeadForge. */
  active: boolean;
  /** Caminho na LeadForge (`/assinar?produto=erp_juridico&ref=…`). */
  path: string;
}

export function fetchReferralView(
  config: IaBridgeConfig,
  tenantSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<ReferralView>> {
  return call(
    config,
    `/api/platform/legispro/indicacoes?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "GET" },
    8_000,
    fetchImpl,
  );
}

export interface OnboardingStepView {
  key: string;
  label: string;
  /** Caminho DO LEGISPRO (`/painel/...`); a tela descarta qualquer outro. */
  href: string;
  done: boolean;
}

export interface OnboardingView {
  steps: OnboardingStepView[];
  done: number;
  total: number;
  complete: boolean;
  /** "Continuar depois": cartão escondido até esta data (ISO), ou `null`. */
  snoozedUntil: string | null;
}

/** Primeiros passos do escritório, concluídos pelos fatos de uso (Feature-052.4). */
export function fetchOnboardingView(
  config: IaBridgeConfig,
  tenantSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<OnboardingView>> {
  return call(
    config,
    `/api/platform/legispro/onboarding?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "GET" },
    8_000,
    fetchImpl,
  );
}

/** "Continuar depois": a LeadForge esconde o cartão por alguns dias. */
export function postOnboardingSnooze(
  config: IaBridgeConfig,
  tenantSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<{ snoozedUntil: string | null }>> {
  return call(
    config,
    `/api/platform/legispro/onboarding?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "POST", body: JSON.stringify({}) },
    8_000,
    fetchImpl,
  );
}

/* ------------- Notificações do escritório (Feature-053.4) ------------- */

export interface NotificationView {
  id: string;
  category: string;
  critical: boolean;
  priority: number;
  title: string;
  body: string;
  /** Caminho DO LEGISPRO (`/painel/...`); a tela descarta qualquer outro. */
  href: string | null;
  createdAt: string;
  readAt: string | null;
  archivedAt: string | null;
  /** Só nos avisos jurídicos do LegisPro: cliente vinculado e CNJ, lidos na
   * hora dentro do acesso de quem vê. Os da LeadForge não trazem. */
  identity?: {
    clientName: string | null;
    clientAccess: "ok" | "restricted" | "unlinked";
    processNumber: string | null;
  };
}

export interface NotificationPreferenceView {
  category: string;
  enabled: boolean;
  /** Obrigatória: não pode ser desligada. */
  locked: boolean;
}

export type NotificationAction =
  | { acao: "ler" | "arquivar"; id: string }
  | { acao: "ler-todas" }
  | {
      acao: "preferencia";
      preferencia: { category: string; enabled: boolean };
    };

/** Consulta (lista, contagem ou preferências) da pessoa `lp:<id>`; a organização é a do slug. */
export function fetchNotifications<T>(
  config: IaBridgeConfig,
  tenantSlug: string,
  subject: string,
  params: Readonly<Record<string, string>>,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<T>> {
  const query = new URLSearchParams({
    ...params,
    tenantSlug,
    sujeito: subject,
  });
  return call<T>(
    config,
    `/api/platform/legispro/notificacoes?${query.toString()}`,
    { method: "GET" },
    8_000,
    fetchImpl,
  );
}

/** Ler, arquivar, ler todas ou mudar preferência da pessoa `lp:<id>`. */
export function postNotificationAction<T>(
  config: IaBridgeConfig,
  tenantSlug: string,
  subject: string,
  action: NotificationAction,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<T>> {
  return call<T>(
    config,
    `/api/platform/legispro/notificacoes?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "POST", body: JSON.stringify({ ...action, sujeito: subject }) },
    8_000,
    fetchImpl,
  );
}

/* ------------- Pesquisa de satisfação (Feature-054.1) ------------- */

export interface SurveyView {
  surveyId: string;
  kind: "NPS" | "CSAT";
  question: string;
  periodKey: string;
}

/** A pesquisa devida agora para a pessoa `lp:<id>` (a LeadForge decide), ou `null`. */
export function fetchSurvey(
  config: IaBridgeConfig,
  tenantSlug: string,
  subject: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<{ survey: SurveyView | null }>> {
  const query = new URLSearchParams({ tenantSlug, sujeito: subject });
  return call(
    config,
    `/api/platform/legispro/pesquisa?${query.toString()}`,
    { method: "GET" },
    8_000,
    fetchImpl,
  );
}

/** Envia a nota; a LeadForge confere de novo se a pesquisa está devida. */
export function postSurveyAnswer(
  config: IaBridgeConfig,
  tenantSlug: string,
  subject: string,
  answer: {
    surveyId: string;
    periodKey: string;
    score: number;
    comment?: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<{ created: boolean }>> {
  return call(
    config,
    `/api/platform/legispro/pesquisa?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "POST", body: JSON.stringify({ ...answer, sujeito: subject }) },
    8_000,
    fetchImpl,
  );
}

/* ------- Dados cadastrais do titular (Feature-077, teste pelo Google) ------- */

export const REGISTRATION_FIELDS = [
  "contactName",
  "personType",
  "cpfCnpj",
  "phone",
  "birthDate",
  "zipCode",
  "streetName",
  "streetNumber",
  "neighborhood",
  "city",
  "state",
] as const;

export interface RegistrationDataValues {
  contactName: string | null;
  personType: "PF" | "PJ" | null;
  /** Sempre mascarado pela LeadForge. */
  cpfCnpj: string | null;
  phone: string | null;
  birthDate: string | null;
  zipCode: string | null;
  streetName: string | null;
  streetNumber: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
}

export interface RegistrationDataView {
  signupVia: string | null;
  intent: string | null;
  trialEndsAt: string | null;
  required: boolean;
  profileComplete: boolean;
  missingFields: string[];
  values: RegistrationDataValues;
  suggestions: { contactName: string | null };
}

/** Campos que o LegisPro envia; ausente = manter o que está na LeadForge. */
export interface RegistrationDataInput {
  contactName?: string;
  personType?: "PF" | "PJ";
  cpfCnpj?: string;
  phone?: string;
  birthDate?: string;
  zipCode?: string;
  streetName?: string;
  streetNumber?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
}

/** O titular do escritório na LeadForge; dados pessoais, nunca logados. */
export function fetchRegistrationData(
  config: IaBridgeConfig,
  tenantSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<RegistrationDataView>> {
  return call<RegistrationDataView>(
    config,
    `/api/platform/legispro/dados-cadastrais?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "GET" },
    8_000,
    fetchImpl,
  );
}

export function putRegistrationData(
  config: IaBridgeConfig,
  tenantSlug: string,
  input: RegistrationDataInput,
  fetchImpl: typeof fetch = fetch,
): Promise<IaBridgeResult<RegistrationDataView>> {
  return call<RegistrationDataView>(
    config,
    `/api/platform/legispro/dados-cadastrais?tenantSlug=${encodeURIComponent(tenantSlug)}`,
    { method: "PUT", body: JSON.stringify(input) },
    15_000,
    fetchImpl,
  );
}
