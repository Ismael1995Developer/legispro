import { NextRequest, NextResponse } from "next/server";
import { assertCanGrant, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { createRoleSchema } from "@/lib/roles/validation";
import { createRole, listRoles } from "@/lib/roles/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requirePermission("roles", "VIEW");
    const roles = await listRoles();
    return NextResponse.json({ roles });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requirePermission("roles", "MANAGE");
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
    for (const grant of parsed.data.permissions) {
      await assertCanGrant(user.id, user.role, grant.resource, grant.action);
    }

    const role = await createRole(parsed.data, user.id);
    return NextResponse.json({ role }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
