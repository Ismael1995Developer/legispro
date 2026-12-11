import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { reopenAssessment } from "@/lib/tributario/service";
import {
  periodMonthSchema,
  reopenAssessmentSchema,
} from "@/lib/tributario/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ mes: string }> };

/** POST — reabre apuração fechada (finance:APPROVE, motivo auditado). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "finance",
      "APPROVE",
    );
    const mes = periodMonthSchema.safeParse((await params).mes);
    if (!mes.success)
      return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    const parsed = reopenAssessmentSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    return NextResponse.json({
      assessment: await reopenAssessment(
        tenant.tenantId,
        mes.data,
        parsed.data.reason,
        user.id,
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
