import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { updateSettings } from "@/lib/socios/service";
import { updateSettingsSchema } from "@/lib/socios/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const parsed = updateSettingsSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    return NextResponse.json({
      settings: await updateSettings(tenant.tenantId, parsed.data, user.id),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
