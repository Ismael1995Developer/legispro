import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getKanbanItems, moveKanbanItem } from "@/lib/agenda/kanban-repository";
import { AGENDA_STATUSES } from "@/lib/agenda/labels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/agenda/kanban — todos os cards operacionais (sem Reunião). */
export async function GET() {
  try {
    await requireAuth();
    const items = await getKanbanItems();
    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

const moveSchema = z.object({
  kind: z.enum(["prazo", "audiencia", "agendamento", "agenda_event"]),
  id: z.number().int().positive(),
  status: z.enum(AGENDA_STATUSES),
});

/** PATCH /api/painel/agenda/kanban — move um card para outra coluna. */
export async function PATCH(req: NextRequest) {
  try {
    await requireAuth();
    const parsed = moveSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const { kind, id, status } = parsed.data;
    const result = await moveKanbanItem(kind, id, status);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error ?? "Não foi possível mover o card." },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
