import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { listHistory } from "@/lib/dados/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/dados/historico — lista unificada de importações e exportações. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user.id);
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const result = await listHistory(tenant.tenantId, { page });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
