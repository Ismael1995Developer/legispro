import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { fetchIaStatus, readIaBridgeConfig } from "@/lib/ia/leadforge-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET — situação da IA do escritório (Feature-027.5): ligada, termos aceitos,
 * saldo e modelos do plano. Vem da LeadForge pela ponte; sem configuração, a
 * IA aparece como indisponível.
 */
export async function GET() {
  try {
    const { tenant } = await requireTenant();
    const planoUrl = process.env.LEADFORGE_PLANO_URL?.trim();
    const plano = planoUrl && /^https?:\/\//i.test(planoUrl) ? planoUrl : null;
    const config = readIaBridgeConfig();
    if (!config) {
      return NextResponse.json({ available: false, planoUrl: plano });
    }
    const result = await fetchIaStatus(config, tenant.tenantSlug);
    if (!result.ok) {
      return NextResponse.json({ available: false, planoUrl: plano });
    }
    return NextResponse.json({
      available: true,
      planoUrl: plano,
      ...result.data,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
