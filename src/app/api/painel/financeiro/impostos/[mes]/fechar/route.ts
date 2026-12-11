import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { closeAssessment } from "@/lib/tributario/service";
import {
  closeAssessmentSchema,
  periodMonthSchema,
} from "@/lib/tributario/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ mes: string }> };

/** POST — fecha a apuração; gerar o título de pagamento exige também
 * finance:CREATE. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const mes = periodMonthSchema.safeParse((await params).mes);
    if (!mes.success)
      return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    const parsed = closeAssessmentSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    if (parsed.data.createPaymentEntry)
      await requireTenantPermission("finance", "CREATE");
    return NextResponse.json({
      assessment: await closeAssessment(
        tenant.tenantId,
        mes.data,
        parsed.data,
        user.id,
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
