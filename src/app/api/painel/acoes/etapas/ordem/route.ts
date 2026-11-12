import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { reorderLegalActionStages } from "@/lib/acoes/stage-repository";
import { reorderLegalActionStagesSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin humano do escritório, com o módulo de Processos no plano. */
async function adminTenant() {
  const user = await requireAdmin();
  const tenant = await resolveTenantContext(user.id);
  assertResourceEnabled(tenant.modules, "actions");
  return { user, tenant };
}

/** Nova ordem das colunas do Kanban — lista completa das etapas ativas. */
export async function PUT(req: NextRequest) {
  try {
    const { user, tenant } = await adminTenant();
    const parsed = reorderLegalActionStagesSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ordem inválida", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const stages = await reorderLegalActionStages(
      parsed.data.stageIds,
      tenant.tenantId,
      user.id,
      undefined,
      parsed.data.pipelineId,
    );
    return NextResponse.json({ stages });
  } catch (error) {
    return handleApiError(error);
  }
}
