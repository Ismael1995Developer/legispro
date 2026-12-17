import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import {
  fetchExtrasView,
  fetchPlanoView,
  readIaBridgeConfig,
  type ExtrasView,
  type PlanoView,
} from "@/lib/ia/leadforge-client";
import { leadforgePlanoUrl } from "@/lib/ia/plano-route";
import { composeUpgradeCatalog } from "@/lib/ia/upgrade-catalog";
import { fetchLandingOffer, readLeadforgeBase } from "@/lib/landing/offer";
import { MODULE_KEYS } from "@/lib/modules/catalog";
import {
  attachCheckout,
  buildMarketplace,
  mergeRemoteModules,
} from "@/lib/marketplace/catalog";
import type { RemoteModuleCard } from "@/lib/marketplace/catalog";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIVE = new Set(["active", "scheduled", "removal_scheduled"]);

const remoteModuleSchema = z.object({
  key: z.string().min(1).max(80),
  name: z.string().min(1).max(80),
  summary: z.string().max(240),
  category: z.string().min(1).max(60),
  state: z.enum(["disponivel", "em_breve"]),
  monthlyCents: z.number().int().nonnegative().nullable(),
  yearlyCents: z.number().int().nonnegative().nullable(),
  limits: z.array(z.string().max(80)).max(12),
  purchasable: z.literal(false),
});

async function fetchPublishedModules(): Promise<RemoteModuleCard[]> {
  const base = readLeadforgeBase();
  if (!base) return [];
  try {
    const response = await fetch(
      `${base}/api/public/saas/modulos/erp_juridico`,
      { signal: AbortSignal.timeout(4_000), cache: "no-store" },
    );
    if (!response.ok) return [];
    const body = (await response.json()) as { items?: unknown };
    if (!Array.isArray(body.items)) return [];
    return body.items.flatMap((item) => {
      const parsed = remoteModuleSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    return [];
  }
}

/**
 * Catálogo do Marketplace para a organização autenticada.
 * A oferta pública não traz dados de outro tenant. O plano vem da ponte,
 * sempre com o slug desta organização. Sem oferta, a tela fica indisponível
 * e o restante do LegisPro segue.
 */
export async function GET() {
  try {
    await requireAdmin();
    const { tenant } = await requireTenant();
    const offerResult = await fetchLandingOffer();
    const offer = offerResult.status === "ok" ? offerResult.offer : null;
    const config = readIaBridgeConfig();
    let plan = null;
    let extras: ExtrasView | null = null;
    let plano: PlanoView | null = null;
    if (config) {
      const [extrasRes, planoRes] = await Promise.all([
        fetchExtrasView(config, tenant.tenantSlug),
        fetchPlanoView(config, tenant.tenantSlug),
      ]);
      if (extrasRes.ok) extras = extrasRes.data;
      if (planoRes.ok) {
        plano = planoRes.data;
        if (plano.subscription) {
          plan = {
            packageCode: plano.subscription.packageCode,
            packageLabel: plano.subscription.packageLabel,
            addonLabels: plano.addons
              .filter((item) => ACTIVE.has(item.status))
              .map((item) => item.label),
          };
        }
      }
    }
    const catalog = buildMarketplace({
      offer,
      plan,
      ownAddons: extras?.addons ?? null,
    });
    const remote = await fetchPublishedModules();
    const upgrade = composeUpgradeCatalog({
      offer,
      extras,
      plano,
      modules: tenant.modules ? [...tenant.modules] : [...MODULE_KEYS],
      planoUrl: leadforgePlanoUrl(),
      checkoutBase: readLeadforgeBase(),
    });
    const hrefByKey = new Map(
      upgrade.addons.map((item) => [item.key, item.href]),
    );
    const cards = attachCheckout(
      mergeRemoteModules(catalog.cards, remote),
      hrefByKey,
    );
    return NextResponse.json({
      available: true,
      contractingEnabled: cards.some((card) => card.purchasable),
      versionNumber: offer?.versionNumber ?? null,
      planLabel: plan?.packageLabel ?? null,
      cards,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
