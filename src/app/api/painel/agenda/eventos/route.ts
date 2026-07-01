import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  createStandaloneEvent,
  isGoogleConnected,
  type CalendarEventInput,
} from "@/lib/integracoes/google";
import { createEventSchema } from "@/lib/agenda/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Combina "YYYY-MM-DD" + "HH:MM" num Date no fuso do Brasil (-03:00). */
function at(dateYmd: string, timeHm: string): Date {
  return new Date(`${dateYmd}T${timeHm}:00-03:00`);
}

/**
 * POST /api/painel/agenda/eventos — cria um evento avulso e o sincroniza com o
 * Google Agenda (opcionalmente com link do Meet).
 */
export async function POST(req: NextRequest) {
  try {
    await requireAuth();

    if (!(await isGoogleConnected())) {
      return NextResponse.json(
        { error: "Google Agenda não conectado. Conecte em Configurações." },
        { status: 400 },
      );
    }

    const parsed = createEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }
    const v = parsed.data;

    const summary =
      v.tipo && v.tipo !== "Compromisso" ? `[${v.tipo}] ${v.title}` : v.title;

    const start = v.allDay ? at(v.date, "12:00") : at(v.date, v.startTime!);
    const end = v.allDay
      ? null
      : v.endTime
        ? at(v.date, v.endTime)
        : new Date(start.getTime() + 3600_000);

    const online = v.modality === "online";
    const input: CalendarEventInput = {
      summary,
      description: v.description || undefined,
      location: online ? "Online" : v.location || undefined,
      start,
      end,
      allDay: v.allDay,
      createMeet: online && v.createMeet,
    };

    const result = await createStandaloneEvent(input);
    if (!result) {
      return NextResponse.json(
        { error: "Não foi possível criar o evento no Google Agenda." },
        { status: 502 },
      );
    }

    return NextResponse.json(
      { id: result.id, meetLink: result.meetLink },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
