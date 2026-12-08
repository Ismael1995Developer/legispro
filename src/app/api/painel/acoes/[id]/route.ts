import { NextRequest, NextResponse } from "next/server";
import { actionProcessVisible } from "@/lib/acoes/process-scope";
import { requireAdmin } from "@/lib/auth";
import {
  requireTenantPermission,
  resolveTenantContext,
} from "@/lib/tenant/context";
import { scopeContextFor } from "@/lib/permissions/repository";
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
  user: { id: number; tenantId: string | null },
  scope: string,
): Promise<ScopeContext> {
  return await scopeContextFor(user.id, scope, user.tenantId);
}

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "actions",
      "VIEW",
    );
    const action = await getLegalAction(
      parsePositiveId((await params).id, "Ação"),
      tenant.tenantId,
    );
    if (!action) {
      return NextResponse.json(
        { error: "Ação não encontrada" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user, scope);
    if (
      !isOwnerInScope(scope, action.responsibleId, ctx) ||
      !(await actionProcessVisible(user, action.processId, tenant.tenantId))
    ) {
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
    const { user, scope, tenant } = await requireTenantPermission(
      "actions",
      "EDIT",
    );
    const id = parsePositiveId((await params).id, "Ação");

    const existing = await getLegalAction(id, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Ação não encontrada" },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user, scope);
    if (
      !isOwnerInScope(scope, existing.responsibleId, ctx) ||
      !(await actionProcessVisible(user, existing.processId, tenant.tenantId))
    ) {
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
    const action = await updateLegalAction(
      id,
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ action });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user);
    await deleteLegalAction(
      parsePositiveId((await params).id, "Ação"),
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
