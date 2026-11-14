import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { resetUserPassword } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Gera senha temporária, força troca no próximo login e revoga sessões (Épico 36). */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    const tempPassword = await resetUserPassword(
      numId,
      user.id,
      tenant.tenantId,
      user.role,
    );
    return NextResponse.json({ tempPassword });
  } catch (error) {
    return handleApiError(error);
  }
}
