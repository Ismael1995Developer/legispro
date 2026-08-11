import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  isOwnerInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  getProcessDetail,
  updateProcess,
  deleteProcess,
} from "@/lib/processos/process-repository";
import { updateProcessSchema } from "@/lib/processos/validation";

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

/** GET /api/painel/processos/[id] — ficha completa (com prazos e audiências). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("processes", "VIEW");
    const { id } = await params;
    const process = await getProcessDetail(Number(id));
    if (!process) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, process.responsibleLawyerId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este processo." },
        { status: 403 },
      );
    }
    return NextResponse.json({ process });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/processos/[id] — atualiza a ficha (inclui status/arquivar). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("processes", "EDIT");
    const { id } = await params;
    const body = await req.json();

    const parsed = updateProcessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const existing = await getProcessDetail(Number(id));
    if (!existing) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este processo." },
        { status: 403 },
      );
    }

    const process = await updateProcess(Number(id), parsed.data);
    return NextResponse.json({ process });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/processos/[id] — exclusão definitiva. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("processes", "DELETE");
    const { id } = await params;

    const existing = await getProcessDetail(Number(id));
    if (!existing) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este processo." },
        { status: 403 },
      );
    }

    await deleteProcess(Number(id), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
