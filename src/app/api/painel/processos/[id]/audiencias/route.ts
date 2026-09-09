import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  addHearing,
  getProcessOwner,
} from "@/lib/processos/process-repository";
import { createHearingSchema } from "@/lib/processos/validation";
import { pushAndNotifyHearing } from "@/lib/agenda/google-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/processos/[id]/audiencias — cria uma audiência no processo. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireTenantPermission("hearings", "CREATE");
    const { user, scope, tenant } = await requireTenantPermission(
      "processes",
      "VIEW",
    );
    const { id } = await params;

    const process = await getProcessOwner(Number(id), tenant.tenantId);
    if (!process) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, process.responsibleLawyerId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este processo." },
        { status: 403 },
      );
    }

    const body = await req.json();

    const parsed = createHearingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const hearing = await addHearing(Number(id), tenant.tenantId, parsed.data);

    // Espelha no Google Agenda + avisa o escritório (best-effort).
    try {
      await pushAndNotifyHearing(hearing.id, tenant.tenantId);
    } catch (syncError) {
      console.error(
        "Audiência criada, mas falha ao sincronizar/avisar:",
        syncError,
      );
    }

    return NextResponse.json({ hearing }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
