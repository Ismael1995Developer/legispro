import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  getDeadlineOwner,
  updateDeadline,
  deleteDeadline,
} from "@/lib/processos/process-repository";
import { updateDeadlineSchema } from "@/lib/processos/validation";
import { syncDeadline, removeDeadlineEvent } from "@/lib/agenda/google-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; prazoId: string }> };

/** PATCH /api/painel/processos/[id]/prazos/[prazoId] — edita ou conclui/reabre. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "deadlines",
      "EDIT",
    );
    const { id, prazoId } = await params;

    const existing = await getDeadlineOwner(
      Number(id),
      tenant.tenantId,
      Number(prazoId),
    );
    if (!existing) {
      return NextResponse.json(
        { error: "Prazo não encontrado." },
        { status: 404 },
      );
    }
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, existing.ownerId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este prazo." },
        { status: 403 },
      );
    }

    const body = await req.json();

    const parsed = updateDeadlineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const deadline = await updateDeadline(
      Number(id),
      tenant.tenantId,
      Number(prazoId),
      parsed.data,
      user.id,
    );

    // Prazo concluído sai do Google; senão, atualiza o evento sem duplicar.
    try {
      if (deadline.completedAt) {
        await removeDeadlineEvent(Number(prazoId), tenant.tenantId);
      } else {
        await syncDeadline(Number(prazoId), tenant.tenantId);
      }
    } catch (syncError) {
      console.error("Prazo atualizado, mas falha ao sincronizar:", syncError);
    }

    return NextResponse.json({ deadline });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/processos/[id]/prazos/[prazoId] — remove o prazo. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "deadlines",
      "DELETE",
    );
    const { id, prazoId } = await params;

    const existing = await getDeadlineOwner(
      Number(id),
      tenant.tenantId,
      Number(prazoId),
    );
    if (!existing) {
      return NextResponse.json(
        { error: "Prazo não encontrado." },
        { status: 404 },
      );
    }
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, existing.ownerId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este prazo." },
        { status: 403 },
      );
    }

    // Remove o evento do Google antes de apagar (usa o googleEventId da linha).
    try {
      await removeDeadlineEvent(Number(prazoId), tenant.tenantId);
    } catch (syncError) {
      console.error("Falha ao remover evento do Google:", syncError);
    }
    await deleteDeadline(Number(id), tenant.tenantId, Number(prazoId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
