import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { addDeadline } from "@/lib/processos/process-repository";
import { createDeadlineSchema } from "@/lib/processos/validation";
import { pushAndNotifyDeadline } from "@/lib/agenda/google-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/processos/[id]/prazos — cria um prazo no processo. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id } = await params;
    const body = await req.json();

    const parsed = createDeadlineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const deadline = await addDeadline(Number(id), parsed.data);

    // Espelha no Google Agenda + avisa o escritório (best-effort).
    try {
      await pushAndNotifyDeadline(deadline.id);
    } catch (syncError) {
      console.error(
        "Prazo criado, mas falha ao sincronizar/avisar:",
        syncError,
      );
    }

    return NextResponse.json({ deadline }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
