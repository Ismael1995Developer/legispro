import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import {
  createDistribution,
  DistributionAboveProfitError,
} from "@/lib/socios/service";
import { createDistributionSchema } from "@/lib/socios/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — distribuição de lucros. Acima do lucro apurado: 409 com o valor
 * disponível; confirmar exige finance:APPROVE e motivo. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "CREATE");
    const parsed = createDistributionSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    if (parsed.data.aboveProfitConfirmed)
      await requireTenantPermission("finance", "APPROVE");
    const result = await createDistribution(
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json(result, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    if (error instanceof DistributionAboveProfitError)
      return NextResponse.json(
        {
          error: error.message,
          code: "ABOVE_PROFIT",
          availableProfit: error.availableCents / 100,
        },
        { status: 409 },
      );
    return handleApiError(error);
  }
}
