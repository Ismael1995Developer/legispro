import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getGroupBatches } from "@/lib/dados/full-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ groupId: string }> };

/** GET /api/painel/dados/completo/importar/[groupId] — status combinado dos 3 sub-lotes. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user.id);
    const { groupId } = await params;
    const batches = await getGroupBatches(groupId, tenant.tenantId);
    if (batches.length === 0) {
      return NextResponse.json(
        { error: "Importação completa não encontrada." },
        { status: 404 },
      );
    }
    return NextResponse.json({ groupId, batches });
  } catch (error) {
    return handleApiError(error);
  }
}
