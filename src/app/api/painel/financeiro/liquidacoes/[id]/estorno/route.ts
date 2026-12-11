import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import { reverseSettlement } from "@/lib/financeiro/settlement";
import { reverseSettlementSchema } from "@/lib/financeiro/settlement-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/financeiro/liquidacoes/[id]/estorno — estorna com motivo
 * (nada é apagado; a liquidação fica no histórico marcada como estornada). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const { id } = await params;
    const body = await req.json().catch(() => undefined);

    const parsed = reverseSettlementSchema.safeParse(body);
    if (!parsed.success) return invalidInputResponse(parsed.error);

    const result = await reverseSettlement(
      parsePositiveId(id, "Liquidação"),
      tenant.tenantId,
      parsed.data.reason,
      user.id,
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
