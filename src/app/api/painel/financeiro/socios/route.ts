import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { createPartner, listPartners } from "@/lib/socios/service";
import { createPartnerSchema } from "@/lib/socios/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/financeiro/socios — sócios, planos e configuração. */
export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    return NextResponse.json(await listPartners(tenant.tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "CREATE");
    const parsed = createPartnerSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    const partner = await createPartner(tenant.tenantId, parsed.data, user.id);
    return NextResponse.json({ partner }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
