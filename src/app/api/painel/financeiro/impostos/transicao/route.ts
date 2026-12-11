import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import {
  markPreviouslyTaxed,
  transitionCandidates,
} from "@/lib/tributario/service";
import { markPreviouslyTaxedSchema } from "@/lib/tributario/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — receitas com competência anterior a 2027 ainda em aberto em 2027. */
export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    return NextResponse.json({
      candidates: await transitionCandidates(tenant.tenantId),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST — marca/desmarca `tributado_anteriormente` em lote. Altera dado
 * fiscal de lançamento histórico: finance:APPROVE e confirmação do contador. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "finance",
      "APPROVE",
    );
    const parsed = markPreviouslyTaxedSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    return NextResponse.json(
      await markPreviouslyTaxed(tenant.tenantId, parsed.data, user.id),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
