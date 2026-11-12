import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { z } from "zod";
import {
  applyPipelineDistribution,
  listDistributionBatches,
  planPipelineDistribution,
} from "@/lib/acoes/pipeline-distribution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const applySchema = z.object({
  actionIds: z.array(z.number().int().positive()).min(1).max(5000),
});

/** Admin humano do escritório, com o módulo de Processos no plano. */
async function adminTenant() {
  const user = await requireAdmin();
  const tenant = await resolveTenantContext(user.id);
  assertResourceEnabled(tenant.modules, "actions");
  return { user, tenant };
}

/** GET — prévia (nada é gravado) + lotes recentes (para desfazer). */
export async function GET() {
  try {
    const { tenant } = await adminTenant();
    const [plan, batches] = await Promise.all([
      planPipelineDistribution(tenant.tenantId),
      listDistributionBatches(tenant.tenantId),
    ]);
    return NextResponse.json({ plan, batches });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST — aplica às ações confirmadas na prévia. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await adminTenant();
    const parsed = applySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Seleção inválida" }, { status: 400 });
    }
    const result = await applyPipelineDistribution(
      parsed.data.actionIds,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
