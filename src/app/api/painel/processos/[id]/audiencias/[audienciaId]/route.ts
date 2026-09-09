import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  getHearingOwner,
  updateHearing,
  deleteHearing,
} from "@/lib/processos/process-repository";
import { updateHearingSchema } from "@/lib/processos/validation";
import { syncHearing, removeHearingEvent } from "@/lib/agenda/google-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; audienciaId: string }> };

/** PATCH /api/painel/processos/[id]/audiencias/[audienciaId] — edita a audiência. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "hearings",
      "EDIT",
    );
    const { id, audienciaId } = await params;

    const existing = await getHearingOwner(
      Number(id),
      tenant.tenantId,
      Number(audienciaId),
    );
    if (!existing) {
      return NextResponse.json(
        { error: "Audiência não encontrada." },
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
        { error: "Você não tem permissão sobre esta audiência." },
        { status: 403 },
      );
    }

    const body = await req.json();

    const parsed = updateHearingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const hearing = await updateHearing(
      Number(id),
      tenant.tenantId,
      Number(audienciaId),
      parsed.data,
    );

    // Só audiências "agendada" ficam no Google; as demais saem. Reagendou → atualiza.
    try {
      if (hearing.status === "agendada") {
        await syncHearing(Number(audienciaId), tenant.tenantId);
      } else {
        await removeHearingEvent(Number(audienciaId), tenant.tenantId);
      }
    } catch (syncError) {
      console.error(
        "Audiência atualizada, mas falha ao sincronizar:",
        syncError,
      );
    }

    return NextResponse.json({ hearing });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/processos/[id]/audiencias/[audienciaId] — remove a audiência. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, scope, tenant } = await requireTenantPermission(
      "hearings",
      "DELETE",
    );
    const { id, audienciaId } = await params;

    const existing = await getHearingOwner(
      Number(id),
      tenant.tenantId,
      Number(audienciaId),
    );
    if (!existing) {
      return NextResponse.json(
        { error: "Audiência não encontrada." },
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
        { error: "Você não tem permissão sobre esta audiência." },
        { status: 403 },
      );
    }

    try {
      await removeHearingEvent(Number(audienciaId), tenant.tenantId);
    } catch (syncError) {
      console.error("Falha ao remover evento do Google:", syncError);
    }
    await deleteHearing(Number(id), tenant.tenantId, Number(audienciaId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
