import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  isOwnerInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteLegalAction,
  getLegalAction,
  updateLegalAction,
} from "@/lib/acoes/repository";
import { updateLegalActionSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

async function buildScopeContext(
  userId: number,
  scope: string,
): Promise<ScopeContext> {
  return {
    userId,
    departmentPeerIds:
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(userId) : [],
  };
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("actions", "VIEW");
    const action = await getLegalAction(
      parsePositiveId((await params).id, "Ação"),
    );
    if (!action) {
      return NextResponse.json(
        { error: "Ação não encontrada" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, action.responsibleId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre esta ação." },
        { status: 403 },
      );
    }
    return NextResponse.json({ action });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("actions", "EDIT");
    const id = parsePositiveId((await params).id, "Ação");

    const existing = await getLegalAction(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Ação não encontrada" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.responsibleId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre esta ação." },
        { status: 403 },
      );
    }

    const parsed = updateLegalActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const action = await updateLegalAction(id, parsed.data, user.id);
    return NextResponse.json({ action });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    await deleteLegalAction(
      parsePositiveId((await params).id, "Ação"),
      user.id,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
