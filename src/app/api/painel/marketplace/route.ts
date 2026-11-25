import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import { fetchPlanoView, readIaBridgeConfig } from "@/lib/ia/leadforge-client";
import { fetchLandingOffer } from "@/lib/landing/offer";
import { buildMarketplace } from "@/lib/marketplace/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIVE = new Set(["active", "scheduled", "removal_scheduled"]);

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
    if (config) {
      const plano = await fetchPlanoView(config, tenant.tenantSlug);
      if (plano.ok && plano.data.subscription) {
        plan = {
          packageCode: plano.data.subscription.packageCode,
          packageLabel: plano.data.subscription.packageLabel,
          addonLabels: plano.data.addons
            .filter((item) => ACTIVE.has(item.status))
            .map((item) => item.label),
        };
      }
    }
    const catalog = buildMarketplace({ offer, plan });
    return NextResponse.json({
      available: catalog.available,
      contractingEnabled: false,
      versionNumber: offer?.versionNumber ?? null,
      planLabel: plan?.packageLabel ?? null,
      cards: catalog.cards,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
