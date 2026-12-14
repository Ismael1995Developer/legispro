import { NextRequest, NextResponse } from "next/server";
import { assertCanGrantAll } from "@/lib/auth";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { agentSchema, updateUserSchema } from "@/lib/users/validation";
import { isAgentKind } from "@/lib/permissions/agent-policy";
import { updateAgent } from "@/lib/users/agents";
import {
  deleteUser,
  getUserDetail,
  removeUserFromTenant,
  updateUser,
  UserHasContentError,
  UserHasOtherMembershipsError,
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

/** Edita perfil, cargo, organização, status e permissões de um usuário ou,
 * com `kind: "AI"`, o cadastro de um agente (status: `status-agente`). */
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    const body = await req.json();
    if (isAgentKind(body?.kind)) {
      const agent = agentSchema.safeParse(body);
      if (!agent.success) {
        return NextResponse.json(
          { error: agent.error.issues[0]?.message ?? "Dados inválidos" },
          { status: 400 },
        );
      }
      await updateAgent(numId, agent.data, user, tenant.tenantId);
      const updated = await getUserDetail(numId, tenant.tenantId);
      return NextResponse.json({ user: updated });
    }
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
      user,
      tenant.tenantId,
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
 * `?unlink=1` remove só o vínculo com este escritório (`removeUserFromTenant`).
 * `?transferContentTo=<id>` reatribui artigos do blog e anotações de CRM
 * (as duas relações `Cascade`) antes de excluir, na mesma transação. Sem o
 * parâmetro, e havendo conteúdo, responde 409 com `needsContentTransfer` e as
 * contagens — a UI usa isso para perguntar o novo autor em vez de só barrar.
 * Conta ainda vinculada a outro escritório → 409 com `needsUnlink`.
 */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    if (req.nextUrl.searchParams.get("unlink") === "1") {
      await removeUserFromTenant(numId, user.id, tenant.tenantId, user.role);
      return NextResponse.json({ ok: true, unlinked: true });
    }
    const raw = req.nextUrl.searchParams.get("transferContentTo");
    const transferTo = raw ? parsePositiveId(raw) : undefined;
    await deleteUser(numId, user.id, tenant.tenantId, user.role, transferTo);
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
    if (error instanceof UserHasOtherMembershipsError) {
      return NextResponse.json(
        {
          error: error.message,
          needsUnlink: true,
          otherTenantCount: error.otherTenantCount,
        },
        { status: 409 },
      );
    }
    return handleApiError(error);
  }
}
