import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { createProfile, listProfiles } from "@/lib/tributario/service";
import { createTaxProfileSchema } from "@/lib/tributario/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — histórico de perfis tributários (vigente primeiro). */
export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    return NextResponse.json({ profiles: await listProfiles(tenant.tenantId) });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST — novo perfil (troca de regime/modo); encerra o vigente na véspera. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const parsed = createTaxProfileSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    return NextResponse.json(
      { profile: await createProfile(tenant.tenantId, parsed.data, user.id) },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
