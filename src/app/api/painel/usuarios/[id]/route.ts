import { NextRequest, NextResponse } from "next/server";
import { assertCanGrantAll, requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateUserSchema } from "@/lib/users/validation";
import { deleteUser, getUserDetail, updateUser } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Detalhe completo: dados, organização, matriz de permissões resolvida, pendências. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("users", "VIEW");
    const { id } = await params;
    const detail = await getUserDetail(parsePositiveId(id));
    if (!detail) {
      return NextResponse.json(
        { error: "Usuário não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ user: detail });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Edita perfil, cargo, organização, status e permissões de um usuário. */
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }

    // Épico 50 — não conceder a um usuário uma permissão que quem está
    // editando não possui.
    await assertCanGrantAll(
      user.id,
      user.role,
      parsed.data.permissions.filter((g) => g.granted),
    );

    await updateUser(numId, parsed.data, user.id, user.role);
    const detail = await getUserDetail(numId);
    return NextResponse.json({ user: detail });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Exclusão física (irreversível) — ver as guardas em `deleteUser()`. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("users", "MANAGE");
    const { id } = await params;
    await deleteUser(parsePositiveId(id), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
