import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { cancelAgreement } from "@/lib/acordos/repository";
import { cancelAgreementSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/acordos/[id]/cancelar — cancela o acordo sem apagar
 * nada: parcelas ainda não recebidas viram canceladas no Financeiro;
 * parcelas já pagas são preservadas. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("agreements", "EDIT");
    const id = parsePositiveId((await params).id, "Acordo");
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
