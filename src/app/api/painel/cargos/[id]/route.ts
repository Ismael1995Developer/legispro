import { NextRequest, NextResponse } from "next/server";
import { assertCanGrant, requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateRoleSchema } from "@/lib/roles/validation";
import { deleteRole, getRole, updateRole } from "@/lib/roles/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("roles", "VIEW");
    const { id } = await params;
    const role = await getRole(parsePositiveId(id));
    if (!role) {
      return NextResponse.json(
        { error: "Cargo não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ role });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("roles", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    const body = await req.json();
    const parsed = updateRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }

    for (const grant of parsed.data.permissions) {
      await assertCanGrant(user.id, user.role, grant.resource, grant.action);
    }

    const role = await updateRole(numId, parsed.data, user.id);
    return NextResponse.json({ role });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("roles", "MANAGE");
    const { id } = await params;
    await deleteRole(parsePositiveId(id), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
