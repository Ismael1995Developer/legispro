import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateLegalActionPipeline } from "@/lib/acoes/pipeline-repository";
import { updateLegalActionPipelineSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Admin humano do escritório, com o módulo de Processos no plano. */
async function adminTenant() {
  const user = await requireAdmin();
  const tenant = await resolveTenantContext(user.id);
  assertResourceEnabled(tenant.modules, "actions");
  return { user, tenant };
}

/** PATCH — renomear, área, tipo, padrão da área ou arquivar (`active:false`,
 * só sem ações em andamento). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await adminTenant();
    const id = parsePositiveId((await params).id, "Pipeline");
    const parsed = updateLegalActionPipelineSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const pipeline = await updateLegalActionPipeline(
      id,
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ pipeline });
  } catch (error) {
    return handleApiError(error);
  }
}
