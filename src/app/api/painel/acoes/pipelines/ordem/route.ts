import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { reorderLegalActionPipelines } from "@/lib/acoes/pipeline-repository";
import { reorderLegalActionPipelinesSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin humano do escritório, com o módulo de Processos no plano. */
async function adminTenant() {
  const user = await requireAdmin();
  const tenant = await resolveTenantContext(user.id);
  assertResourceEnabled(tenant.modules, "actions");
  return { user, tenant };
}

/** PUT — nova ordem dos pipelines (lista completa dos ativos). */
export async function PUT(req: NextRequest) {
  try {
    const { user, tenant } = await adminTenant();
    const parsed = reorderLegalActionPipelinesSchema.safeParse(
      await req.json(),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Ordem inválida" }, { status: 400 });
    }
    const pipelines = await reorderLegalActionPipelines(
      parsed.data.pipelineIds,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ pipelines });
  } catch (error) {
    return handleApiError(error);
  }
}
