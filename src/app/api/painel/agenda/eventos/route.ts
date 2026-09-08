import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { createAgendaEventSchema } from "@/lib/agenda/agenda-event-validation";
import { createAgendaEvent } from "@/lib/agenda/agenda-event-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/painel/agenda/eventos — cria um evento avulso (Reunião/Perícia/
 * Outro). Persiste localmente sempre; a sincronização com o Google Agenda é
 * best-effort (não bloqueia o salvamento se o Google não estiver conectado).
 */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requirePermission("agenda", "CREATE");

    const parsed = createAgendaEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }

    const event = await createAgendaEvent(parsed.data, user.id);
    return NextResponse.json(
      {
        id: event.id,
        meetLink: event.meetLink,
        googleSynced: event.syncStatus === "OK",
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
