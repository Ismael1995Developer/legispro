/**
 * Monta a tela de upgrade a partir da oferta publicada na LeadForge
 * (todos os planos, extras e serviços) e do que o escritório já tem.
 * O preço e o nome vêm da oferta. Ligar um item abre o checkout; a
 * liberação acontece depois que a LeadForge confirma o pagamento.
 */

import {
  packageLimits,
  subscribeUrl,
  type LandingOffer,
  type LandingPackage,
} from "@/lib/landing/offer";
import { contratarUrl } from "@/lib/ia/contratar-url";

const RANK = { free: 0, plus: 1, premium: 2 } as const;
export type PackageCode = keyof typeof RANK;

/**
 * Situação comercial de um extra ou serviço. Só `active` e `removing` estão
 * liberados no escritório: `scheduled` começa na renovação e `available` não
 * foi contratado. A tela nunca mostra "liberado" antes da confirmação.
 */
export type ItemStatus = "available" | "scheduled" | "active" | "removing";

export interface CatalogItem {
  key: string;
  label: string;
  summary: string | null;
  /** Situação comercial; `active` abaixo vale só para `active` e `removing`. */
  status: ItemStatus;
  /**
   * O resumo contradizia o nome (ex.: "Processos adicionais" com "+50
   * Usuários"). O resumo é descartado e o cliente confere no checkout.
   */
  summaryConflict: boolean;
  priceCents: number;
  /** monthly = assinatura; once = pagamento único. */
  cycle: "monthly" | "once";
  highlights: string[];
  href: string | null;
  active: boolean;
}

export interface PlanCardData {
  code: PackageCode;
  label: string;
  monthlyCents: number | null;
  yearlyCents: number | null;
  /** Limites e módulos publicados pela LeadForge para este plano. */
  limits: string[];
  modules: string[];
  /** Relação com o plano atual. `unknown` quando o plano atual não é conhecido. */
  relation: "current" | "upgrade" | "downgrade" | "unknown";
  href: string | null;
}

export interface ActiveAddon {
  label: string;
  status: ItemStatus;
}

export interface UpgradeCatalog {
  currentLabel: string | null;
  currentCode: PackageCode | null;
  plans: PlanCardData[];
  activeAddons: ActiveAddon[];
  upgrades: CatalogItem[];
  addons: CatalogItem[];
  services: CatalogItem[];
}

interface LooseAddon {
  key?: string;
  label?: string;
  summary?: string | null;
  monthlyCents?: number;
  path?: string | null;
  active?: boolean;
  status?: string;
}

interface LooseService {
  key?: string;
  label?: string;
  amountCents?: number;
  path?: string | null;
  active?: boolean;
  status?: string;
}

interface LooseUpgrade {
  targetLabel?: string;
  path?: string | null;
  priceCents?: number;
  highlights?: string[];
  cycle?: "monthly" | "yearly";
}

interface LoosePlanPrice {
  code?: string;
  monthlyCents?: number | null;
  yearlyCents?: number | null;
}

interface LooseExtras {
  upgrade?: LooseUpgrade | null;
  upgrades?: LooseUpgrade[];
  addons?: LooseAddon[];
  services?: LooseService[];
  /** Preço de cada plano na versão do escritório (LeadForge nova). */
  plans?: LoosePlanPrice[];
}

interface LoosePlano {
  subscription?: { packageCode?: string; packageLabel?: string } | null;
  addons?: { label: string; status: string }[];
}

function asPackageCode(value: string | null | undefined): PackageCode | null {
  const code = (value ?? "").trim().toLowerCase();
  if (
    code === "basic" ||
    code === "basico" ||
    code === "essencial" ||
    code === "free"
  ) {
    return "free";
  }
  if (code === "plus" || code === "profissional") return "plus";
  if (code === "premium") return "premium";
  return null;
}

function currentCode(
  plano: LoosePlano | null,
  packages: LandingPackage[],
): PackageCode | null {
  const fromCode = asPackageCode(plano?.subscription?.packageCode);
  if (fromCode) return fromCode;
  const label = plano?.subscription?.packageLabel?.trim().toLowerCase();
  if (!label) return null;
  return (
    packages.find((item) => item.label.trim().toLowerCase() === label)?.code ??
    asPackageCode(label)
  );
}

function originOf(
  planoUrl: string | null,
  checkoutBase: string | null,
): string | null {
  if (checkoutBase) return checkoutBase.replace(/\/+$/, "");
  if (!planoUrl) return null;
  try {
    return new URL(planoUrl).origin;
  } catch {
    return null;
  }
}

function itemHref(
  planoUrl: string | null,
  checkoutBase: string | null,
  path: string | null | undefined,
  query: Record<string, string>,
): string | null {
  if (path) return contratarUrl(planoUrl, path);
  const origin = originOf(planoUrl, checkoutBase);
  if (!origin) return null;
  const url = new URL("/assinar", origin);
  url.searchParams.set("produto", "erp_juridico");
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

/* ------------------------- unidade do extra (A5.7) ------------------------- */

type Resource = "users" | "processes" | "storage" | "oabs";

const RESOURCE_PATTERNS: [Resource, RegExp][] = [
  ["users", /usu[aá]rio|membro|assento|licen[cç]a/i],
  ["processes", /processo/i],
  ["storage", /armazen|espa[cç]o|\bgb\b|\bmb\b/i],
  ["oabs", /\boab/i],
];

function resourceOf(text: string | null | undefined): Resource | null {
  if (!text) return null;
  for (const [resource, pattern] of RESOURCE_PATTERNS) {
    if (pattern.test(text)) return resource;
  }
  return null;
}

/**
 * O nome do extra manda: se o resumo ("+50 Usuários") fala de outro recurso
 * que o nome ("Processos adicionais"), o resumo está errado na origem e é
 * descartado, em vez de mostrar uma unidade falsa ao cliente.
 */
export function reconcileSummary(
  label: string,
  summary: string | null,
): { summary: string | null; conflict: boolean } {
  const fromLabel = resourceOf(label);
  const fromSummary = resourceOf(summary);
  if (fromLabel && fromSummary && fromLabel !== fromSummary) {
    return { summary: null, conflict: true };
  }
  return { summary, conflict: false };
}

/** Situação do extra a partir do que a LeadForge informou do plano contratado. */
function addonStatus(
  item: { key: string; label: string },
  plano: LoosePlano | null,
  modules: readonly string[],
  flagged?: boolean,
): ItemStatus {
  if (flagged || modules.includes(item.key)) return "active";
  const owned = (plano?.addons ?? []).find(
    (addon) =>
      addon.label.trim().toLowerCase() === item.label.trim().toLowerCase(),
  );
  if (!owned) return "available";
  if (owned.status === "active") return "active";
  if (owned.status === "removal_scheduled") return "removing";
  if (owned.status === "scheduled") return "scheduled";
  return "available";
}

function serviceStatus(item: LooseService): ItemStatus {
  return serviceIsActive(item) ? "active" : "available";
}

function serviceIsActive(item: LooseService): boolean {
  if (item.active) return true;
  const status = (item.status ?? "").toLowerCase();
  return status === "paid" || status === "active" || status === "liberado";
}

function mergeByKey<T extends { key: string }>(lists: T[][]): T[] {
  const seen = new Map<string, T>();
  for (const list of lists) {
    for (const item of list) {
      if (!item.key || seen.has(item.key)) continue;
      seen.set(item.key, item);
    }
  }
  return [...seen.values()];
}

/**
 * Planos com o preço da versão do escritório quando a LeadForge o informa.
 * A oferta pública é a do cadastro novo: depois que o dono muda o preço, ela
 * deixa de ser o que este escritório paga (a cobrança usa a versão dele).
 */
function packagesWithOwnPrices(
  packages: LandingPackage[],
  plans: LoosePlanPrice[] | undefined,
): LandingPackage[] {
  if (!plans?.length) return packages;
  const byCode = new Map(plans.map((plan) => [plan.code, plan]));
  return packages.map((pkg) => {
    const own = byCode.get(pkg.code);
    if (!own) return pkg;
    return {
      ...pkg,
      monthlyCents: own.monthlyCents ?? null,
      yearlyCents: own.yearlyCents ?? null,
    };
  });
}

/**
 * Extras da oferta pública que este escritório pode contratar: à venda e do
 * plano atual, mais os que ele já contratou (seguem visíveis). Só vale quando
 * a LeadForge não respondeu os extras da versão do escritório (ela já devolve
 * a lista filtrada e com o preço certo).
 */
function publicAddonsFor(
  offer: LandingOffer | null,
  current: PackageCode | null,
  plano: LoosePlano | null,
): LandingOffer["addons"] {
  const owned = new Set(
    (plano?.addons ?? []).map((addon) => addon.label.trim().toLowerCase()),
  );
  return (offer?.addons ?? []).filter(
    (item) =>
      owned.has(item.label.trim().toLowerCase()) ||
      (item.onSale !== false &&
        (current === null || item.packages.includes(current))),
  );
}

export function composeUpgradeCatalog(input: {
  offer: LandingOffer | null;
  extras: LooseExtras | null;
  plano: LoosePlano | null;
  modules: readonly string[];
  planoUrl: string | null;
  checkoutBase: string | null;
}): UpgradeCatalog {
  const packages = packagesWithOwnPrices(
    input.offer?.packages ?? [],
    input.extras?.plans,
  );
  const current = currentCode(input.plano, packages);
  const preferred = new Map<string, string | null>();
  const upgradesFromExtras = [
    ...(input.extras?.upgrade ? [input.extras.upgrade] : []),
    ...(input.extras?.upgrades ?? []),
  ];
  for (const item of upgradesFromExtras) {
    const label = item.targetLabel?.trim().toLowerCase();
    if (label) preferred.set(label, item.path ?? null);
  }

  const upgrades: CatalogItem[] = packages
    .filter((item) => (current ? RANK[item.code] > RANK[current] : true))
    .filter((item) => item.monthlyCents != null)
    .map((item) => {
      const path = preferred.get(item.label.trim().toLowerCase());
      const href =
        (path ? contratarUrl(input.planoUrl, path) : null) ??
        subscribeUrl(
          originOf(input.planoUrl, input.checkoutBase),
          item.code,
          "monthly",
        );
      return {
        key: item.code,
        label: item.label,
        summary: null,
        status: "available" as const,
        summaryConflict: false,
        priceCents: item.monthlyCents ?? 0,
        cycle: "monthly" as const,
        highlights: packageLimits(item),
        href,
        active: false,
      };
    });

  if (upgrades.length === 0) {
    for (const item of upgradesFromExtras) {
      if (!item.targetLabel || item.priceCents == null) continue;
      upgrades.push({
        key: item.targetLabel,
        label: item.targetLabel,
        summary: null,
        status: "available",
        summaryConflict: false,
        priceCents: item.priceCents,
        cycle: "monthly",
        highlights: item.highlights ?? [],
        href: itemHref(input.planoUrl, input.checkoutBase, item.path, {
          plano: item.targetLabel,
        }),
        active: false,
      });
    }
  }

  // Com a resposta da LeadForge, valem só os extras e serviços da versão do
  // escritório (filtrados pelo plano dele, sem item fora de venda, com o
  // preço que será cobrado). A oferta pública é só a reserva sem resposta.
  const bridged = input.extras !== null;
  const offerAddons = (
    bridged ? [] : publicAddonsFor(input.offer, current, input.plano)
  ).map((item) => ({
    key: item.key,
    label: item.label,
    summary: item.summary,
    monthlyCents: item.monthlyCents,
    path: null as string | null,
    active: false,
  }));
  const extraAddons = (input.extras?.addons ?? [])
    .filter((item) => item.key && item.label && item.monthlyCents != null)
    .map((item) => ({
      key: item.key as string,
      label: item.label as string,
      summary: item.summary ?? null,
      monthlyCents: item.monthlyCents as number,
      path: item.path ?? null,
      active: Boolean(item.active),
    }));

  const addons = mergeByKey([extraAddons, offerAddons]).map((item) => {
    const status = addonStatus(item, input.plano, input.modules, item.active);
    const copy = reconcileSummary(item.label, item.summary ?? null);
    return {
      key: item.key,
      label: item.label,
      summary: copy.summary,
      summaryConflict: copy.conflict,
      status,
      priceCents: item.monthlyCents,
      cycle: "monthly" as const,
      highlights: [],
      href: itemHref(input.planoUrl, input.checkoutBase, item.path, {
        extra: item.key,
      }),
      active: status === "active" || status === "removing",
    };
  });

  const offerServices = (bridged ? [] : (input.offer?.services ?? [])).map(
    (item) => ({
      key: item.key,
      label: item.label,
      amountCents: item.amountCents,
      path: item.path ?? null,
      active: false,
      status: undefined as string | undefined,
    }),
  );
  const extraServices = (input.extras?.services ?? [])
    .filter((item) => item.key && item.label && item.amountCents != null)
    .map((item) => ({
      key: item.key as string,
      label: item.label as string,
      amountCents: item.amountCents as number,
      path: item.path ?? null,
      active: Boolean(item.active),
      status: item.status,
    }));

  const services = mergeByKey([extraServices, offerServices]).map((item) => {
    const status = serviceStatus(item);
    return {
      key: item.key,
      label: item.label,
      summary: null,
      summaryConflict: false,
      status,
      priceCents: item.amountCents,
      cycle: "once" as const,
      highlights: [],
      href: itemHref(input.planoUrl, input.checkoutBase, item.path, {
        servico: item.key,
      }),
      active: status === "active",
    };
  });

  const plans: PlanCardData[] = packages.map((item) => ({
    code: item.code,
    label: item.label,
    monthlyCents: item.monthlyCents,
    yearlyCents: item.yearlyCents,
    limits: packageLimits(item),
    modules: item.modules.filter((m) => !m.planned).map((m) => m.label),
    relation: current
      ? item.code === current
        ? "current"
        : RANK[item.code] > RANK[current]
          ? "upgrade"
          : "downgrade"
      : "unknown",
    href:
      current && item.code === current
        ? null
        : subscribeUrl(
            originOf(input.planoUrl, input.checkoutBase),
            item.code,
            "monthly",
          ),
  }));

  const activeAddons: ActiveAddon[] = (input.plano?.addons ?? []).flatMap(
    (addon) => {
      const status = addonStatus(
        { key: "", label: addon.label },
        input.plano,
        [],
      );
      return status === "available" ? [] : [{ label: addon.label, status }];
    },
  );

  return {
    currentLabel: input.plano?.subscription?.packageLabel ?? null,
    currentCode: current,
    plans,
    activeAddons,
    upgrades,
    addons,
    services,
  };
}
