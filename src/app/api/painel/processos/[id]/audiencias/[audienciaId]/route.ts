import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  updateHearing,
  deleteHearing,
} from "@/lib/processos/process-repository";
import { updateHearingSchema } from "@/lib/processos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; audienciaId: string }> };

/** PATCH /api/painel/processos/[id]/audiencias/[audienciaId] — edita a audiência. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id, audienciaId } = await params;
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
      Number(audienciaId),
      parsed.data,
    );
    return NextResponse.json({ hearing });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/processos/[id]/audiencias/[audienciaId] — remove a audiência. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id, audienciaId } = await params;
    await deleteHearing(Number(id), Number(audienciaId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
