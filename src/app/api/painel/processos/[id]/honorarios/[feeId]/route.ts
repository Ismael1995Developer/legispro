import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteFeeConfiguration,
  updateFeeConfiguration,
} from "@/lib/processos/fee-repository";
import { updateFeeConfigurationSchema } from "@/lib/processos/fee-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; feeId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("processes", "EDIT");
    const values = await params;
    const processId = parsePositiveId(values.id, "Processo");
    const feeId = parsePositiveId(values.feeId, "Configuração de honorários");
    const parsed = updateFeeConfigurationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const fee = await updateFeeConfiguration(
      processId,
      feeId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ fee });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("processes", "EDIT");
    const values = await params;
    const processId = parsePositiveId(values.id, "Processo");
    const feeId = parsePositiveId(values.feeId, "Configuração de honorários");
    await deleteFeeConfiguration(processId, feeId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
