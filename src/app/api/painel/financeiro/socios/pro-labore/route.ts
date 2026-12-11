import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { createProLaboreEvent } from "@/lib/socios/service";
import { createProLaboreEventSchema } from "@/lib/socios/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — lança o pró-labore da competência e gera os títulos (líquido,
 * INSS retido, IRRF, patronal). Reenvio com a mesma chave: 200, mesmo evento. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "CREATE");
    const parsed = createProLaboreEventSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    const result = await createProLaboreEvent(
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json(result, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
