import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { monitoringAdminTenant } from "@/lib/publicacoes/admin-context";
import { simulatePipelineRules } from "@/lib/publicacoes/rules";
import { pipelineRulesSchema } from "@/lib/publicacoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST — simula as regras de UM fluxo (as do corpo, salvas ou não) sobre as
 * publicações vinculadas recentes do escritório. Somente leitura: nada é
 * gravado, movido ou auditado. Mesmo corpo do PUT de `/integracoes/sij`.
 */
export async function POST(req: NextRequest) {
  try {
    const { tenant } = await monitoringAdminTenant({ requireSij: true });
    const parsed = pipelineRulesSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }
    const result = await simulatePipelineRules(
      parsed.data.pipelineId,
      parsed.data.rules,
      tenant.tenantId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
