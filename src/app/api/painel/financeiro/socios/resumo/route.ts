import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { saoPauloDateKey } from "@/lib/datas";
import { partnersSummary } from "@/lib/socios/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?ano=AAAA — pró-labore, distribuições com alertas, lucro disponível e
 * simulador de retirada. */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const raw =
      req.nextUrl.searchParams.get("ano") ?? saoPauloDateKey().slice(0, 4);
    if (!/^20\d{2}$/.test(raw))
      return NextResponse.json({ error: "Ano inválido" }, { status: 400 });
    return NextResponse.json(await partnersSummary(tenant.tenantId, raw));
  } catch (error) {
    return handleApiError(error);
  }
}
