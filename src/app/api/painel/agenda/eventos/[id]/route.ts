import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { updateAgendaEventSchema } from "@/lib/agenda/agenda-event-validation";
import {
  updateAgendaEvent,
  deleteAgendaEvent,
} from "@/lib/agenda/agenda-event-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** GET /api/painel/agenda/eventos/[id] — detalhe (para preencher o formulário de edição). */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAuth();
    const id = parseId((await params).id);
    if (!id) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }
    const event = await prisma.agendaEvent.findUnique({
      where: { id },
      include: {
        responsible: { select: { id: true, name: true, email: true } },
        participants: { select: { id: true, name: true, email: true } },
        client: { select: { id: true, name: true } },
        process: { select: { id: true, processNumber: true } },
        reminders: {
          where: { status: { in: ["PENDING", "SENT"] } },
          select: { offsetMinutes: true },
        },
      },
    });
    if (!event) {
      return NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ event });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/agenda/eventos/[id] — edita o evento (persiste + resync best-effort). */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAuth();
    const id = parseId((await params).id);
    if (!id) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }

    const parsed = updateAgendaEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }

    const updated = await updateAgendaEvent(id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({
      event: updated,
      googleSynced: updated.syncStatus === "OK",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/agenda/eventos/[id] — exclui local + Google (best-effort). */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAuth();
    const id = parseId((await params).id);
    if (!id) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }
    const ok = await deleteAgendaEvent(id);
    if (!ok) {
      return NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
