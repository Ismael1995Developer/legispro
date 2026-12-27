/**
 * Oferta comercial da landing do Legispro (Feature-032.2).
 *
 * Os planos, preços e limites NÃO moram aqui: vêm da Gestão SaaS da LeadForge,
 * por `GET {LEADFORGE_BRIDGE_URL}/api/public/saas/ofertas/erp_juridico`
 * (rota pública de leitura, sem credencial). Esta camada só busca, VALIDA e
 * formata. Sem resposta válida a landing mostra "planos indisponíveis": nunca
 * um valor guardado no código nem um preço antigo.
 */

import { z } from "zod";

const limitSchema = z.object({
  label: z.string().min(1).max(80),
  unit: z.string().max(10).nullable(),
  amount: z.number().nonnegative(),
});

const moduleSchema = z.object({
  label: z.string().min(1).max(80),
  write: z.boolean(),
  planned: z.boolean(),
  limits: z.array(limitSchema).max(12),
});

const priceCents = z.number().int().nonnegative().max(100_000_000).nullable();

const packageSchema = z.object({
  code: z.enum(["free", "plus", "premium"]),
  label: z.string().min(1).max(40),
  monthlyCents: priceCents,
  yearlyCents: priceCents,
  modules: z.array(moduleSchema).max(12),
  /**
   * Feature-074.9: a LeadForge diz explicitamente se o pacote inclui o
   * monitoramento avançado pela OAB. Ausente = LeadForge antiga.
   */
  oabMonitoring: z.boolean().optional().catch(undefined),
});

const addonSchema = z.object({
  /** Feature-074.9: `false` = fora de venda (não aparece). */
  onSale: z.boolean().optional().catch(undefined),
  key: z.string().min(1).max(60),
  label: z.string().min(1).max(80),
  summary: z.string().max(120).nullable(),
  packages: z.array(z.enum(["free", "plus", "premium"])),
  monthlyCents: z.number().int().nonnegative(),
  yearlyCents: priceCents,
  path: z.string().max(400).nullable().optional(),
});

const serviceSchema = z.object({
  key: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  amountCents: z.number().int().nonnegative().max(100_000_000),
  path: z.string().max(400).nullable().optional(),
});

/** Forma pública devolvida pela LeadForge (`PublicOffer`). Campo desconhecido é ignorado.
 * Serviço malformado é descartado para não derrubar o catálogo inteiro. */
export const landingOfferSchema = z.object({
  productKey: z.literal("erp_juridico"),
  versionNumber: z.number().int().positive(),
  currency: z.literal("BRL"),
  /**
   * Dias da promoção publicada (1 a 90). Ausente, zero ou fora da faixa
   * vira null e não esconde o preço: a página só deixa de afirmar o teste.
   */
  promotionDays: z
    .unknown()
    .optional()
    .transform((value) =>
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 90
        ? value
        : null,
    ),
  /**
   * Dias que o cadastro novo recebe. 0 = trial desligado. Ausente = API antiga:
   * a landing cai em `promotionDays`.
   */
  trialDays: z.number().int().min(0).max(90).optional(),
  /**
   * Feature-074: estado do teste dito pela LeadForge. `unknown` = a LeadForge
   * não conseguiu ler a política (vem com `trialDays: 0`, que aí NÃO quer
   * dizer desligado). Ausente = API antiga. Valor estranho vira ausente.
   */
  trialStatus: z.enum(["on", "off", "unknown"]).optional().catch(undefined),
  packages: z.array(packageSchema).min(1).max(3),
  addons: z.array(addonSchema).max(40).default([]),
  services: z
    .array(z.unknown())
    .max(40)
    .default([])
    .transform((items) =>
      items.flatMap((item) => {
        const parsed = serviceSchema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
      }),
    ),
});

export type LandingOffer = z.infer<typeof landingOfferSchema>;
export type LandingPackage = LandingOffer["packages"][number];
export type BillingCycle = "monthly" | "yearly";

export type TrialAnnouncement = number | "off" | "unknown";

function inTrialRange(days: number | null | undefined): days is number {
  return (
    typeof days === "number" &&
    Number.isInteger(days) &&
    days >= 1 &&
    days <= 90
  );
}

/**
 * O que a landing pode dizer sobre o teste, com a oferta já em mãos.
 * `trialDays` 0 é desligado e não cai no teto da versão. Campo ausente
 * (API antiga) usa `promotionDays`. Sem nenhum dos dois, a página não afirma.
 */
export function trialAnnouncement(
  offer: {
    trialDays?: number | null;
    promotionDays?: number | null;
    trialStatus?: "on" | "off" | "unknown";
  } | null,
): TrialAnnouncement {
  if (!offer) return "unknown";
  // Feature-074: com o estado explícito, nunca cai no teto da versão.
  if (offer.trialStatus === "unknown") return "unknown";
  if (offer.trialStatus === "off") return "off";
  if (offer.trialStatus === "on") {
    return inTrialRange(offer.trialDays) ? offer.trialDays : "unknown";
  }
  if (typeof offer.trialDays === "number") {
    return inTrialRange(offer.trialDays) ? offer.trialDays : "off";
  }
  return inTrialRange(offer.promotionDays) ? offer.promotionDays : "unknown";
}

/** Dias que o CTA pode anunciar. Desligado ou desconhecido vira `null`. */
export function visibleTrialDays(
  offer: Parameters<typeof trialAnnouncement>[0],
): number | null {
  const state = trialAnnouncement(offer);
  return typeof state === "number" ? state : null;
}

export type OfferResult =
  | { status: "ok"; offer: LandingOffer }
  | {
      status: "unavailable";
      reason: "not_configured" | "not_published" | "error";
    };

/** Base da LeadForge (sem barra final), ou `null` se não configurada/inválida. */
export function readLeadforgeBase(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  const base = env.LEADFORGE_BRIDGE_URL?.trim().replace(/\/+$/, "");
  return base && /^https?:\/\//i.test(base) ? base : null;
}

const SUCCESS_TTL_MS = 5 * 60_000;
const FAILURE_TTL_MS = 30_000;
const TIMEOUT_MS = 4_000;

let cache: { at: number; result: OfferResult } | null = null;
let inflight: Promise<OfferResult> | null = null;

export function resetOfferCache(): void {
  cache = null;
  inflight = null;
}

/**
 * Busca a oferta. NUNCA lança. O resultado fica em memória por 5 min quando
 * deu certo e 30 s quando falhou: a rota pública da LeadForge limita por IP
 * (60/min) e todas as consultas do servidor saem do mesmo IP, então uma rajada
 * de visitas não pode virar uma rajada de consultas.
 *
 * Feature-046.9: com uma oferta boa já vencida, a página responde NA HORA com
 * ela e atualiza em segundo plano (stale-while-revalidate). Antes, a cada 5
 * min um visitante esperava a ida à LeadForge (medido: 7,8 s até o 1º byte).
 * Só a 1ª visita depois de reiniciar espera. Uma falha na atualização não
 * troca a oferta boa por "indisponível": tenta de novo em 30 s.
 */
export async function fetchLandingOffer(
  fetchImpl: typeof fetch = fetch,
  env: Readonly<Record<string, string | undefined>> = process.env,
  now: number = Date.now(),
): Promise<OfferResult> {
  const base = readLeadforgeBase(env);
  if (!base) return { status: "unavailable", reason: "not_configured" };

  if (cache) {
    const ttl = cache.result.status === "ok" ? SUCCESS_TTL_MS : FAILURE_TTL_MS;
    if (now - cache.at < ttl) return cache.result;
    if (cache.result.status === "ok") {
      void refresh(fetchImpl, base, now);
      return cache.result;
    }
  }

  return refresh(fetchImpl, base, now);
}

/** Uma ida à LeadForge por vez, mesmo com várias visitas chegando juntas. */
function refresh(
  fetchImpl: typeof fetch,
  base: string,
  now: number,
): Promise<OfferResult> {
  inflight ??= request(fetchImpl, base)
    .then((result) => {
      const keepGood = result.status !== "ok" && cache?.result.status === "ok";
      cache = keepGood
        ? // mantém a oferta boa e tenta de novo daqui a 30 s
          { at: now - SUCCESS_TTL_MS + FAILURE_TTL_MS, result: cache!.result }
        : { at: now, result };
      return keepGood ? cache.result : result;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

async function request(
  fetchImpl: typeof fetch,
  base: string,
): Promise<OfferResult> {
  try {
    const res = await fetchImpl(
      `${base}/api/public/saas/ofertas/erp_juridico`,
      {
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (res.status === 404) {
      const body = (await res.json().catch(() => null)) as {
        indisponivel?: boolean;
      } | null;
      return {
        status: "unavailable",
        reason: body?.indisponivel ? "not_published" : "error",
      };
    }
    if (!res.ok) return { status: "unavailable", reason: "error" };
    const parsed = landingOfferSchema.safeParse(await res.json());
    if (!parsed.success) return { status: "unavailable", reason: "error" };
    return { status: "ok", offer: parsed.data };
  } catch {
    return { status: "unavailable", reason: "error" };
  }
}

/* ----------------------------- formatação ----------------------------- */

const BRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** Centavos → "R$ 59,90". */
export function formatBRL(cents: number): string {
  return BRL.format(cents / 100);
}

/** Preço do ciclo, ou `null` quando o plano não o publica. */
export function priceFor(
  pkg: Pick<LandingPackage, "monthlyCents" | "yearlyCents">,
  cycle: BillingCycle,
): number | null {
  return cycle === "monthly" ? pkg.monthlyCents : pkg.yearlyCents;
}

/**
 * Economia do anual sobre 12 mensalidades, SÓ com os dois valores vindos da
 * oferta. `null` quando não há economia real (não inventa desconto).
 */
export function annualSavings(
  pkg: Pick<LandingPackage, "monthlyCents" | "yearlyCents">,
): { cents: number; percent: number } | null {
  const { monthlyCents, yearlyCents } = pkg;
  if (!monthlyCents || !yearlyCents) return null;
  const full = monthlyCents * 12;
  const cents = full - yearlyCents;
  if (cents <= 0) return null;
  return { cents, percent: Math.round((cents / full) * 100) };
}

/** Singular dos rótulos de limite que o catálogo publica no plural. */
const SINGULAR: Record<string, string> = {
  usuários: "usuário",
  "processos ativos": "processo ativo",
};

/** Um limite do plano em texto: "5 usuários", "1 usuário", "20 GB de armazenamento". */
export function limitText(limit: {
  label: string;
  unit: string | null;
  amount: number;
}): string {
  const amount = limit.amount.toLocaleString("pt-BR");
  const lower = limit.label.toLocaleLowerCase("pt-BR");
  const label = limit.amount === 1 ? (SINGULAR[lower] ?? lower) : lower;
  return limit.unit
    ? `${amount} ${limit.unit} de ${label}`
    : `${amount} ${label}`;
}

/** Limites de todos os módulos do plano, sem repetição, na ordem da oferta. */
export function packageLimits(pkg: LandingPackage): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const planModule of pkg.modules) {
    for (const limit of planModule.limits) {
      const text = limitText(limit);
      if (!seen.has(text)) {
        seen.add(text);
        lines.push(text);
      }
    }
  }
  return lines;
}

function resourceFamily(text: string): string | null {
  const t = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/\boab/.test(t)) return "oab";
  if (/armazen|\bgb\b|\bmb\b|espaco/.test(t)) return "storage";
  if (/usuari|membro/.test(t)) return "users";
  if (/process/.test(t)) return "processes";
  return null;
}

/**
 * Quantidade do extra ("+1 Usuário"). Some quando fala de um recurso diferente
 * do nome (nome de processos somando usuários): a página não repete a
 * contradição nem inventa a quantidade certa.
 */
export function addonSummary(addon: {
  label: string;
  summary: string | null;
}): string | null {
  if (!addon.summary) return null;
  const fromLabel = resourceFamily(addon.label);
  const fromSummary = resourceFamily(addon.summary);
  return fromLabel && fromSummary && fromLabel !== fromSummary
    ? null
    : addon.summary;
}

/**
 * Linhas de limite da comparação: um rótulo da oferta ("Usuários") e o valor
 * de cada plano, na ordem dos planos ("5", "100 GB"). `null` = o plano não
 * publica esse limite.
 */
export function planLimitRows(
  packages: LandingPackage[],
): { label: string; values: (string | null)[] }[] {
  const labels: string[] = [];
  for (const pkg of packages) {
    for (const planModule of pkg.modules) {
      for (const limit of planModule.limits) {
        if (!labels.includes(limit.label)) labels.push(limit.label);
      }
    }
  }
  return labels.map((label) => ({
    label,
    values: packages.map((pkg) => {
      const limit = pkg.modules
        .flatMap((planModule) => planModule.limits)
        .find((item) => item.label === label);
      if (!limit) return null;
      const amount = limit.amount.toLocaleString("pt-BR");
      return limit.unit ? `${amount} ${limit.unit}` : amount;
    }),
  }));
}

/**
 * Feature-074: "Testar grátis" leva ao cadastro de teste da LeadForge (só
 * e-mail e senha). Nada na URL concede o teste: a LeadForge confere a política
 * no servidor ao cadastrar e de novo ao criar o escritório.
 */
export function trialStartUrl(base: string | null): string | null {
  if (!base) return null;
  return `${base}/testar?produto=erp_juridico`;
}

/** Âncora da demonstração ilustrativa da landing ("Ver exemplo de publicação"). */
export const EXAMPLE_ANCHOR = "exemplo";

/**
 * Feature-074.9: o pacote inclui o monitoramento avançado pela OAB? Só pelo
 * que a oferta declara: o campo explícito ou, de uma LeadForge antiga, o
 * módulo do fornecedor publicado no próprio pacote. Nunca pelo nome do
 * plano nem pela presença de "Processos".
 */
export function includesOabMonitoring(pkg: LandingPackage): boolean {
  if (typeof pkg.oabMonitoring === "boolean") return pkg.oabMonitoring;
  return pkg.modules.some((m) => isProviderModule(m.label) && !m.planned);
}

/**
 * O pacote traz a consulta de publicações e intimações pela OAB no DJEN? Ela
 * vale em todos os planos (1 OAB inclusa), mas depende do módulo "Processos":
 * sem ele na oferta, a página não promete. Não é o monitoramento avançado.
 */
export function includesDjenPublications(pkg: LandingPackage): boolean {
  return hasModule(pkg, "Processos");
}

type LandingAddon = LandingOffer["addons"][number];

/**
 * Extra de OAB à venda para o plano, ou `null`. Nome e preço são os da oferta:
 * hoje ele soma uma OAB à consulta do DJEN e não libera o monitoramento
 * avançado, então nunca é apresentado como tal.
 */
export function oabAddonFor(
  addons: LandingAddon[],
  code: LandingPackage["code"],
): LandingAddon | null {
  return (
    addons.find(
      (addon) =>
        addon.onSale !== false &&
        resourceFamily(addon.label) === "oab" &&
        addon.packages.includes(code),
    ) ?? null
  );
}

function planList(packages: LandingPackage[]): string {
  const names = new Intl.ListFormat("pt-BR").format(
    packages.map((pkg) => pkg.label),
  );
  return packages.length === 1 ? `no plano ${names}` : `nos planos ${names}`;
}

/**
 * Em quais planos entra o monitoramento avançado e o que os demais já trazem
 * (publicações pela OAB no DJEN), com o preço da OAB adicional, se houver.
 * Texto único do hero, dos planos e das páginas de funcionalidade, montado só
 * com a oferta. `null` quando nenhum plano o inclui.
 */
export function oabAvailability(offer: LandingOffer | null): string | null {
  if (!offer) return null;
  const included = offer.packages.filter(includesOabMonitoring);
  if (included.length === 0) return null;
  const parts = [
    `Monitoramento jurídico avançado incluído ${planList(included)}.`,
  ];
  for (const pkg of offer.packages) {
    if (includesOabMonitoring(pkg)) continue;
    if (!includesDjenPublications(pkg)) {
      parts.push(`O ${pkg.label} não inclui esse recurso.`);
      continue;
    }
    parts.push(
      `O ${pkg.label} já inclui publicações e intimações pela OAB (DJEN).`,
    );
    const addon = oabAddonFor(offer.addons, pkg.code);
    if (addon) {
      parts.push(`${addon.label}: ${formatBRL(addon.monthlyCents)}/mês.`);
    }
  }
  return parts.join(" ");
}

/** Módulo do fornecedor de monitoramento: a marca não aparece na página. */
export function isProviderModule(label: string): boolean {
  return /\bsij\b/i.test(label);
}

/** O plano inclui um módulo pelo nome (ex.: "Processos")? Só o que a oferta traz. */
export function hasModule(pkg: LandingPackage, label: string): boolean {
  return pkg.modules.some((m) => m.label === label && !m.planned);
}

/**
 * Link do botão "Assinar": `/assinar` da LeadForge, que decide no servidor: com
 * sessão leva direto à contratação (`/conta/plano`), sem sessão ao cadastro
 * (Feature-033.B2). O PREÇO nunca vai na URL — o servidor cota de novo ao
 * contratar. O Basic (código interno `free`) vai como `plano=basic`, o nome que
 * o cliente vê na landing.
 */
export function subscribeUrl(
  base: string | null,
  code: LandingPackage["code"],
  cycle: BillingCycle,
): string | null {
  if (!base) return null;
  const query = new URLSearchParams({
    produto: "erp_juridico",
    plano: code === "free" ? "basic" : code,
    ciclo: cycle,
  });
  return `${base}/assinar?${query.toString()}`;
}
