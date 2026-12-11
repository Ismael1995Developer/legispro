import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { listAssessments } from "@/lib/tributario/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?ano=AAAA — apurações gravadas do ano. */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const ano = req.nextUrl.searchParams.get("ano") ?? "";
    if (!/^20\d{2}$/.test(ano))
      return NextResponse.json({ error: "Ano inválido" }, { status: 400 });
    return NextResponse.json({
      assessments: await listAssessments(tenant.tenantId, ano),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
