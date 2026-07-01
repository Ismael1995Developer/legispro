import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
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
    const user = await requireAuth();
    const { id, prazoId } = await params;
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
      Number(prazoId),
      parsed.data,
      user.id,
    );

    // Prazo concluído sai do Google; senão, atualiza o evento sem duplicar.
    try {
      if (deadline.completedAt) {
        await removeDeadlineEvent(Number(prazoId));
      } else {
        await syncDeadline(Number(prazoId));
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
    await requireAuth();
    const { id, prazoId } = await params;
    // Remove o evento do Google antes de apagar (usa o googleEventId da linha).
    try {
      await removeDeadlineEvent(Number(prazoId));
    } catch (syncError) {
      console.error("Falha ao remover evento do Google:", syncError);
    }
    await deleteDeadline(Number(id), Number(prazoId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
