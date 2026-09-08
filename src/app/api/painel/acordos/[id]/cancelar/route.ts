import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { cancelAgreement, getAgreement } from "@/lib/acordos/repository";
import { cancelAgreementSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/acordos/[id]/cancelar — cancela o acordo sem apagar
 * nada: parcelas ainda não recebidas viram canceladas no Financeiro;
 * parcelas já pagas são preservadas. */
export async function POST(req: NextRequest, { params }: Params) {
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
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, existing.responsibleId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este acordo." },
        { status: 403 },
      );
    }

    const parsed = cancelAgreementSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const agreement = await cancelAgreement(id, parsed.data.reason, user.id);
    return NextResponse.json({ agreement });
  } catch (error) {
    return handleApiError(error);
  }
}
