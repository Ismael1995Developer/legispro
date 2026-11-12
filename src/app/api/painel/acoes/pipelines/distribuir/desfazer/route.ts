import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { z } from "zod";
import { undoPipelineDistribution } from "@/lib/acoes/pipeline-distribution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ batchId: z.string().uuid() });

/** Admin humano do escritório, com o módulo de Processos no plano. */
async function adminTenant() {
  const user = await requireAdmin();
  const tenant = await resolveTenantContext(user.id);
  assertResourceEnabled(tenant.modules, "actions");
  return { user, tenant };
}

/** POST — desfaz um lote (só as ações não movidas desde então). */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await adminTenant();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Lote inválido" }, { status: 400 });
    }
    const result = await undoPipelineDistribution(
      parsed.data.batchId,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
