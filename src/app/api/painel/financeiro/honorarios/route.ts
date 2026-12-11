import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import {
  createClientFee,
  listClientFees,
} from "@/lib/processos/client-fee-repository";
import { createClientFeeSchema } from "@/lib/processos/fee-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/financeiro/honorarios?clientId= — honorários do cliente. */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const clientId = parsePositiveId(
      req.nextUrl.searchParams.get("clientId") ?? "",
      "Cliente",
    );
    const fees = await listClientFees(tenant.tenantId, clientId);
    return NextResponse.json({ fees });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/financeiro/honorarios — cadastra honorário independente.
 * Escritório vem da sessão; campo desconhecido: 400. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "CREATE");
    const body = await req.json().catch(() => undefined);
    const parsed = createClientFeeSchema.safeParse(body);
    if (!parsed.success) return invalidInputResponse(parsed.error);
    const fee = await createClientFee(tenant.tenantId, parsed.data, user.id);
    return NextResponse.json({ fee }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
