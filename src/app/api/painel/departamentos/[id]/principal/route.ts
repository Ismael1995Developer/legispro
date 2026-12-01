import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { setPrimaryDepartment } from "@/lib/organizacao/departamentos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/painel/departamentos/:id/principal — A5.1A. Torna este o
 * departamento principal do escritório (o anterior deixa de ser). Nenhum
 * cliente ou processo muda de departamento.
 */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "departments",
      "MANAGE",
    );
    const { id } = await params;
    await setPrimaryDepartment(tenant.tenantId, parsePositiveId(id), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
