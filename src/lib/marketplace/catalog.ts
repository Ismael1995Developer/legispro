/**
 * Marketplace do cliente. Preço, nome e disponibilidade vêm da oferta pública
 * já validada. Rascunho e preço de teste não chegam aqui. Contratar só
 * aponta para o checkout que a LeadForge já devolve; esta tela não cobra.
 */

import type { LandingOffer } from "@/lib/landing/offer";

export const MARKETPLACE_CONTRACTING_ENABLED = false;

export type MarketplaceState =
  | "disponivel"
  | "contratado"
  | "incluido"
  | "em_breve"
  | "incompativel"
  | "indisponivel";

export interface MarketplaceCard {
  key: string;
  name: string;
  summary: string | null;
  category: string;
  state: MarketplaceState;
  priceCents: number | null;
  yearlyCents: number | null;
  cycle: "mensal" | "incluso" | null;
  plans: string[];
  limits: string[];
  purchasable: boolean;
  /** Checkout já existente da LeadForge. Sem este link, a tela não cobra. */
  href: string | null;
}

export interface MarketplacePlan {
  packageCode: string | null;
  packageLabel: string | null;
  addonLabels: string[];
}

function limitsOf(
  modules: LandingOffer["packages"][number]["modules"],
): string[] {
  return modules.flatMap((module) =>
    module.limits.map((limit) =>
      limit.amount === 0
        ? `${limit.label}: 0 (não incluído)`
        : `${limit.label}: ${limit.amount}${limit.unit ? ` ${limit.unit}` : ""}`,
    ),
  );
}

/** Extras da versão do escritório, como a LeadForge os devolve. */
export interface OwnAddonPrice {
  key: string;
  monthlyCents: number;
  yearlyCents: number | null;
}

export function buildMarketplace(input: {
  offer: LandingOffer | null;
  plan: MarketplacePlan | null;
  /**
   * Extras que a LeadForge diz que ESTE escritório pode contratar, com o
   * preço da versão dele. `null`/ausente = a LeadForge não respondeu: vale
   * a oferta pública (sem os itens fora de venda).
   */
  ownAddons?: readonly OwnAddonPrice[] | null;
}): { available: boolean; cards: MarketplaceCard[] } {
  const offer = input.offer;
  if (!offer) return { available: false, cards: [] };

  const current = offer.packages.find(
    (item) => item.code === input.plan?.packageCode,
  );
  const cards: MarketplaceCard[] = [];

  if (current) {
    for (const item of current.modules) {
      cards.push({
        key: `incluso:${item.label}`,
        name: item.label,
        summary: item.write
          ? "Incluído no plano atual."
          : "Incluído no plano atual, somente leitura.",
        category: "Incluído no plano",
        state: item.planned ? "em_breve" : "incluido",
        priceCents: null,
        yearlyCents: null,
        cycle: item.planned ? null : "incluso",
        plans: [current.label],
        limits: limitsOf([item]),
        purchasable: false,
        href: null,
      });
    }
  }

  const contracted = new Set(
    (input.plan?.addonLabels ?? []).map((label) => label.trim().toLowerCase()),
  );

  const own = input.ownAddons
    ? new Map(input.ownAddons.map((item) => [item.key, item]))
    : null;

  for (const addon of offer.addons) {
    const hired = contracted.has(addon.label.trim().toLowerCase());
    // Fora de venda (Feature-074.9): só aparece para quem já contratou.
    if (addon.onSale === false && !hired) continue;
    const mine = own?.get(addon.key);
    const compatible = own
      ? mine !== undefined
      : input.plan?.packageCode == null ||
        addon.packages.includes(
          input.plan.packageCode as LandingOffer["packages"][number]["code"],
        );
    cards.push({
      key: addon.key,
      name: addon.label,
      summary: addon.summary,
      category: "Complemento",
      state: hired ? "contratado" : compatible ? "disponivel" : "incompativel",
      priceCents: mine?.monthlyCents ?? addon.monthlyCents,
      yearlyCents: mine ? mine.yearlyCents : addon.yearlyCents,
      cycle: "mensal",
      plans: addon.packages,
      limits: addon.summary ? [addon.summary] : [],
      purchasable: false,
      href: null,
    });
  }

  return { available: true, cards };
}

export function assertContractingDisabled(
  cards: readonly MarketplaceCard[],
): boolean {
  return (
    MARKETPLACE_CONTRACTING_ENABLED === false &&
    cards.every((card) => card.purchasable === false)
  );
}

export interface RemoteModuleCard {
  key: string;
  name: string;
  summary: string;
  category: string;
  state: "disponivel" | "em_breve";
  monthlyCents: number | null;
  yearlyCents: number | null;
  limits: string[];
  purchasable: false;
}

/** Soma módulos da Gestão de Módulos. O preço é só o que veio na resposta. */
export function mergeRemoteModules(
  cards: readonly MarketplaceCard[],
  remote: readonly RemoteModuleCard[],
): MarketplaceCard[] {
  const known = new Set(cards.map((card) => card.key));
  const extra = remote.flatMap((item): MarketplaceCard[] => {
    if (item.purchasable !== false || known.has(item.key)) return [];
    return [
      {
        key: item.key,
        name: item.name,
        summary: item.summary,
        category: item.category,
        state: item.state,
        priceCents: item.monthlyCents,
        yearlyCents: item.yearlyCents,
        cycle: item.monthlyCents === null ? null : "mensal",
        plans: [],
        limits: item.limits,
        purchasable: false,
        href: null,
      },
    ];
  });
  return [...cards, ...extra];
}

/**
 * Liga o botão Contratar só ao checkout que a LeadForge já devolve.
 * Plano incompatível, incluído ou em breve não recebe o link.
 */
export function attachCheckout(
  cards: readonly MarketplaceCard[],
  hrefByKey: ReadonlyMap<string, string | null>,
): MarketplaceCard[] {
  return cards.map((card) => {
    const href = hrefByKey.get(card.key) ?? null;
    const purchasable = card.state === "disponivel" && Boolean(href);
    return { ...card, href: purchasable ? href : null, purchasable };
  });
}
