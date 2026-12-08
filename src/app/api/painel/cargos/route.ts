import { NextRequest, NextResponse } from "next/server";
import { assertCanGrantAll } from "@/lib/auth";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { createRoleSchema } from "@/lib/roles/validation";
import { createRole, listRoles } from "@/lib/roles/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("roles", "VIEW");
    const roles = await listRoles(tenant.tenantId);
    return NextResponse.json({ roles });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("roles", "MANAGE");
    const body = await req.json();
    const parsed = createRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }

    // Épico 50 — não conceder ao cargo uma permissão que o próprio criador
    // não possui.
    await assertCanGrantAll(user, tenant.tenantId, parsed.data.permissions);

    const role = await createRole(parsed.data, user.id, tenant.tenantId);
    return NextResponse.json({ role }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
