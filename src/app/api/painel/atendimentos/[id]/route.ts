import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getAttendance, deleteAttendance } from "@/lib/atendimentos/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/atendimentos/[id] — um atendimento (com respostas). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id } = await params;
    const attendance = await getAttendance(Number(id));
    if (!attendance) {
      return NextResponse.json(
        { error: "Atendimento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ attendance });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/atendimentos/[id] — exclui o registro (admin). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    await deleteAttendance(Number(id), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
