import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  isOwnerInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteAgreement,
  getAgreement,
  updateAgreement,
} from "@/lib/acordos/repository";
import { updateAgreementSchema } from "@/lib/acordos/validation";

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
    const { user, scope } = await requirePermission("agreements", "VIEW");
    const agreement = await getAgreement(
      parsePositiveId((await params).id, "Acordo"),
    );
    if (!agreement) {
      return NextResponse.json(
        { error: "Acordo não encontrado" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, agreement.responsibleId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este acordo." },
        { status: 403 },
      );
    }
    return NextResponse.json({ agreement });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("agreements", "EDIT");
    const id = parsePositiveId((await params).id, "Acordo");

    const existing = await getAgreement(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Acordo não encontrado" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.responsibleId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este acordo." },
        { status: 403 },
      );
    }

    const parsed = updateAgreementSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    return NextResponse.json({
      agreement: await updateAgreement(id, parsed.data, user.id),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("agreements", "DELETE");
    const id = parsePositiveId((await params).id, "Acordo");

    const existing = await getAgreement(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Acordo não encontrado" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.responsibleId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este acordo." },
        { status: 403 },
      );
    }

    await deleteAgreement(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
