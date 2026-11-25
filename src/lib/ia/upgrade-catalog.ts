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
type PackageCode = keyof typeof RANK;

const ACTIVE_ADDON = new Set(["active", "scheduled", "removal_scheduled"]);

export interface CatalogItem {
  key: string;
  label: string;
  summary: string | null;
  priceCents: number;
  /** monthly = assinatura; once = pagamento único. */
  cycle: "monthly" | "once";
  highlights: string[];
  href: string | null;
  active: boolean;
}

export interface UpgradeCatalog {
  currentLabel: string | null;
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

interface LooseExtras {
  upgrade?: LooseUpgrade | null;
  upgrades?: LooseUpgrade[];
  addons?: LooseAddon[];
  services?: LooseService[];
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

function addonIsActive(
  item: { key: string; label: string },
  plano: LoosePlano | null,
  modules: readonly string[],
  flagged?: boolean,
): boolean {
  if (flagged) return true;
  if (modules.includes(item.key)) return true;
  const owned = plano?.addons ?? [];
  return owned.some(
    (addon) =>
      addon.label.trim().toLowerCase() === item.label.trim().toLowerCase() &&
      ACTIVE_ADDON.has(addon.status),
  );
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

export function composeUpgradeCatalog(input: {
  offer: LandingOffer | null;
  extras: LooseExtras | null;
  plano: LoosePlano | null;
  modules: readonly string[];
  planoUrl: string | null;
  checkoutBase: string | null;
}): UpgradeCatalog {
  const packages = input.offer?.packages ?? [];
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

  const offerAddons = (input.offer?.addons ?? []).map((item) => ({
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

  const addons = mergeByKey([extraAddons, offerAddons]).map((item) => ({
    key: item.key,
    label: item.label,
    summary: item.summary,
    priceCents: item.monthlyCents,
    cycle: "monthly" as const,
    highlights: [],
    href: itemHref(input.planoUrl, input.checkoutBase, item.path, {
      extra: item.key,
    }),
    active: addonIsActive(item, input.plano, input.modules, item.active),
  }));

  const offerServices = (input.offer?.services ?? []).map((item) => ({
    key: item.key,
    label: item.label,
    amountCents: item.amountCents,
    path: item.path ?? null,
    active: false,
    status: undefined as string | undefined,
  }));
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

  const services = mergeByKey([extraServices, offerServices]).map((item) => ({
    key: item.key,
    label: item.label,
    summary: null,
    priceCents: item.amountCents,
    cycle: "once" as const,
    highlights: [],
    href: itemHref(input.planoUrl, input.checkoutBase, item.path, {
      servico: item.key,
    }),
    active: serviceIsActive(item),
  }));

  return {
    currentLabel: input.plano?.subscription?.packageLabel ?? null,
    upgrades,
    addons,
    services,
  };
}
