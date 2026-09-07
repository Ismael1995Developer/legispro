import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { updateAgreementInstallment } from "@/lib/acordos/repository";
import { updateAgreementInstallmentSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; parcelaId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("agreements", "EDIT");
    const values = await params;
    const agreementId = parsePositiveId(values.id, "Acordo");
    const installmentId = parsePositiveId(values.parcelaId, "Parcela");
    const parsed = updateAgreementInstallmentSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const installment = await updateAgreementInstallment(
      agreementId,
      installmentId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ installment });
  } catch (error) {
    return handleApiError(error);
  }
}
