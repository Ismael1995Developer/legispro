import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import { createSettlement, listSettlements } from "@/lib/financeiro/settlement";
import { createSettlementSchema } from "@/lib/financeiro/settlement-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/financeiro/[id]/liquidacoes — histórico (inclui estornadas). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const { id } = await params;
    const settlements = await listSettlements(
      parsePositiveId(id, "Lançamento"),
      tenant.tenantId,
    );
    return NextResponse.json({ settlements });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/financeiro/[id]/liquidacoes — registra pagamento,
 * abatimento ou acréscimo. `requestKey` obrigatória (reenvio = mesma
 * liquidação, 200). Campo desconhecido: 400. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const { id } = await params;
    const body = await req.json().catch(() => undefined);

    const parsed = createSettlementSchema.safeParse(body);
    if (!parsed.success) return invalidInputResponse(parsed.error);

    const result = await createSettlement(
      parsePositiveId(id, "Lançamento"),
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
