import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { getClient } from "@/lib/clientes/client-repository";
import { getClientOverview } from "@/lib/clientes/overview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/clientes/[id]/resumo — indicadores da ficha. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "clients",
      "VIEW",
    );
    const clientId = parsePositiveId((await params).id, "Cliente");
    const client = await getClient(clientId, tenant.tenantId);
    if (!client) {
      return NextResponse.json(
        { error: "Cliente não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, client.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este cliente." },
        { status: 403 },
      );
    }
    const overview = await getClientOverview(clientId, tenant.tenantId);
    return NextResponse.json(overview);
  } catch (error) {
    return handleApiError(error);
  }
}
