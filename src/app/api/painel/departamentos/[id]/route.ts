import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateDepartmentSchema } from "@/lib/departments/validation";
import { canTransferEverything } from "@/lib/organizacao/responsabilidade";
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
    const { tenant } = await requireTenantPermission("departments", "VIEW");
    const { id } = await params;
    const department = await getDepartment(
      parsePositiveId(id),
      tenant.tenantId,
    );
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
    const { user, tenant } = await requireTenantPermission(
      "departments",
      "MANAGE",
    );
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
    const department = await updateDepartment(
      numId,
      parsed.data,
      user.id,
      tenant.tenantId,
    );
    return NextResponse.json({ department });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Exclusão física (irreversível) — ver as guardas em `deleteDepartment()`.
 * A5.1A: com clientes ou processos vinculados, exige `?realocarPara=<id>` e
 * que quem exclui possa transferir TODOS eles (administrador, ou edição de
 * clientes e processos com escopo "Todos"). */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "departments",
      "MANAGE",
    );
    const { id } = await params;
    const raw = req.nextUrl.searchParams.get("realocarPara");
    const reallocateTo = raw ? parsePositiveId(raw) : undefined;
    if (reallocateTo !== undefined && !(await canTransferEverything(user))) {
      return NextResponse.json(
        {
          error:
            "Só quem pode editar todos os clientes e processos realoca os vínculos de um departamento.",
        },
        { status: 403 },
      );
    }
    await deleteDepartment(
      parsePositiveId(id),
      user.id,
      tenant.tenantId,
      reallocateTo,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
