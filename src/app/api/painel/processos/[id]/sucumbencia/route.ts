import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  getSuccumbencyFee,
  upsertSuccumbencyFee,
} from "@/lib/processos/fee-repository";
import { succumbencyFeeSchema } from "@/lib/processos/fee-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/processos/[id]/sucumbencia — previsão/definição atual. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission("processes", "VIEW");
    const processId = parsePositiveId((await params).id, "Processo");
    const fee = await getSuccumbencyFee(processId);
    return NextResponse.json({ fee });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PUT /api/painel/processos/[id]/sucumbencia — cria ou substitui a previsão
 * (registro único por processo). */
export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("processes", "EDIT");
    const processId = parsePositiveId((await params).id, "Processo");
    const parsed = succumbencyFeeSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const fee = await upsertSuccumbencyFee(processId, parsed.data, user.id);
    return NextResponse.json({ fee });
  } catch (error) {
    return handleApiError(error);
  }
}
