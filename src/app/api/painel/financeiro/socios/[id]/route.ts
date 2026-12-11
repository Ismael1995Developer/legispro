import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import { updatePartner } from "@/lib/socios/service";
import { updatePartnerSchema } from "@/lib/socios/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const { id } = await params;
    const parsed = updatePartnerSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    await updatePartner(
      tenant.tenantId,
      parsePositiveId(id, "Sócio"),
      parsed.data,
      user.id,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
