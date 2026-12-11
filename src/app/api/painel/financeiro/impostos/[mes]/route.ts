import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import {
  getAssessment,
  previewPeriod,
  saveAssessment,
} from "@/lib/tributario/service";
import {
  periodMonthSchema,
  saveAssessmentSchema,
} from "@/lib/tributario/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ mes: string }> };

async function month(params: Params["params"]) {
  const parsed = periodMonthSchema.safeParse((await params).mes);
  return parsed.success ? parsed.data : null;
}

/** GET — prévia calculada (não grava) e a apuração gravada, se houver.
 * Fechada: só a gravada, sem recalcular. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const mes = await month(params);
    if (!mes)
      return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    const assessment = await getAssessment(tenant.tenantId, mes);
    if (assessment?.status === "fechado")
      return NextResponse.json({ assessment, preview: null });
    return NextResponse.json({
      assessment,
      preview: await previewPeriod(tenant.tenantId, mes),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PUT — recalcula e grava a apuração aberta (com o valor do contador). */
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const mes = await month(params);
    if (!mes)
      return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    const parsed = saveAssessmentSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    return NextResponse.json({
      assessment: await saveAssessment(
        tenant.tenantId,
        mes,
        parsed.data,
        user.id,
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
