import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getAgenda } from "@/lib/agenda/repository";
import { getGoogleStatus } from "@/lib/integracoes/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/agenda — prazos + audiências consolidados, por data. */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("agenda", "VIEW");
    const clientId =
      Number(new URL(req.url).searchParams.get("clientId")) || undefined;
    const [items, google] = await Promise.all([
      getAgenda(tenant.tenantId, clientId),
      getGoogleStatus(tenant.tenantId),
    ]);
    return NextResponse.json({ items, google });
  } catch (error) {
    return handleApiError(error);
  }
}
