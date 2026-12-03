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
import { tenantLimitStatus } from "@/lib/modules/limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — planos acima do atual e todos os extras/serviços publicados na LeadForge. */
export async function GET() {
  try {
    await requireAdmin();
    const { tenant } = await requireTenant();
    const planoUrl = leadforgePlanoUrl();
    const config = readIaBridgeConfig();
    const offerResult = await fetchLandingOffer();
    const offer = offerResult.status === "ok" ? offerResult.offer : null;

    let extras: ExtrasView | null = null;
    let plano: PlanoView | null = null;
    if (config) {
      const [extrasRes, planoRes] = await Promise.all([
        fetchExtrasView(config, tenant.tenantSlug),
        fetchPlanoView(config, tenant.tenantSlug),
      ]);
      if (extrasRes.ok) extras = extrasRes.data;
      if (planoRes.ok) plano = planoRes.data;
    }

    if (!offer && !extras) {
      return NextResponse.json({ available: false, planoUrl });
    }

    // Consumo × limite vem do próprio banco do escritório (A5.6): a
    // LeadForge diz o plano, o LegisPro mede o que foi usado.
    const usage = await tenantLimitStatus(tenant.tenantId);

    const catalog = composeUpgradeCatalog({
      offer,
      extras,
      plano,
      modules: tenant.modules ? [...tenant.modules] : [...MODULE_KEYS],
      planoUrl,
      checkoutBase: readLeadforgeBase(),
    });
    return NextResponse.json({ available: true, planoUrl, usage, ...catalog });
  } catch (error) {
    return handleApiError(error);
  }
}
