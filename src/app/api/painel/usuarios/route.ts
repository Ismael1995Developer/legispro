import { NextRequest, NextResponse } from "next/server";
import { assertCanGrantAll } from "@/lib/auth";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { createUserSchema } from "@/lib/users/validation";
import { createUser, listUsers } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lista usuários (cargo/departamento/status novos). */
export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("users", "VIEW");
    const users = await listUsers(tenant.tenantId);
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Cria um usuário com cargo, departamento, superior e permissões (Épicos 02-05/33-36). */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }

    // Épico 50 — não conceder a um usuário uma permissão que quem está
    // criando não possui.
    await assertCanGrantAll(
      user,
      tenant.tenantId,
      parsed.data.permissions.filter((g) => g.granted),
    );

    const result = await createUser(
      parsed.data,
      user.id,
      tenant.tenantId,
      user.role,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
