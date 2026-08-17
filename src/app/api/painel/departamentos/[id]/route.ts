import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateDepartmentSchema } from "@/lib/departments/validation";
import {
  deleteDepartment,
  getDepartment,
  updateDepartment,
} from "@/lib/departments/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("departments", "VIEW");
    const { id } = await params;
    const department = await getDepartment(parsePositiveId(id));
    if (!department) {
      return NextResponse.json(
        { error: "Departamento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ department });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("departments", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    const body = await req.json();
    const parsed = updateDepartmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const department = await updateDepartment(numId, parsed.data, user.id);
    return NextResponse.json({ department });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Exclusão física (irreversível) — ver as guardas em `deleteDepartment()`. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("departments", "MANAGE");
    const { id } = await params;
    await deleteDepartment(parsePositiveId(id), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
