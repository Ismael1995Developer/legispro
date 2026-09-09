import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { createDepartmentSchema } from "@/lib/departments/validation";
import {
  createDepartment,
  listDepartments,
} from "@/lib/departments/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("departments", "VIEW");
    const departments = await listDepartments(tenant.tenantId);
    return NextResponse.json({ departments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "departments",
      "MANAGE",
    );
    const body = await req.json();
    const parsed = createDepartmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const department = await createDepartment(
      parsed.data,
      user.id,
      tenant.tenantId,
    );
    return NextResponse.json({ department }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
