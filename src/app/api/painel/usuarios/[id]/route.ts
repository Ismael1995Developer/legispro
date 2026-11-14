import { NextRequest, NextResponse } from "next/server";
import { assertCanGrantAll } from "@/lib/auth";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateUserSchema } from "@/lib/users/validation";
import {
  deleteUser,
  getUserDetail,
  updateUser,
  UserHasContentError,
} from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Detalhe completo: dados, organização, matriz de permissões resolvida, pendências. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("users", "VIEW");
    const { id } = await params;
    const detail = await getUserDetail(parsePositiveId(id), tenant.tenantId);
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
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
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

    await updateUser(numId, parsed.data, user.id, user.role, tenant.tenantId);
    const detail = await getUserDetail(numId, tenant.tenantId);
    return NextResponse.json({ user: detail });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Exclusão física (irreversível) — ver as guardas em `deleteUser()`.
 *
 * `?transferContentTo=<id>` reatribui artigos do blog e anotações de CRM
 * (as duas relações `Cascade`) antes de excluir, na mesma transação. Sem o
 * parâmetro, e havendo conteúdo, responde 409 com `needsContentTransfer` e as
 * contagens — a UI usa isso para perguntar o novo autor em vez de só barrar.
 */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const { id } = await params;
    const raw = req.nextUrl.searchParams.get("transferContentTo");
    const transferTo = raw ? parsePositiveId(raw) : undefined;
    await deleteUser(
      parsePositiveId(id),
      user.id,
      tenant.tenantId,
      user.role,
      transferTo,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof UserHasContentError) {
      return NextResponse.json(
        {
          error: error.message,
          needsContentTransfer: true,
          content: error.content,
        },
        { status: 409 },
      );
    }
    return handleApiError(error);
  }
}
