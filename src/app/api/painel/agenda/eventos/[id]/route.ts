import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  isOwnerInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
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

async function buildScopeContext(
  userId: number,
  scope: string,
): Promise<ScopeContext> {
  return {
    userId,
    departmentPeerIds:
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(userId) : [],
  };
}

/** GET /api/painel/agenda/eventos/[id] — detalhe (para preencher o formulário de edição). */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, scope } = await requirePermission("agenda", "VIEW");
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
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, event.responsibleId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este evento." },
        { status: 403 },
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
    const { user, scope } = await requirePermission("agenda", "EDIT");
    const id = parseId((await params).id);
    if (!id) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }

    const existing = await prisma.agendaEvent.findUnique({
      where: { id },
      select: { responsibleId: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.responsibleId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este evento." },
        { status: 403 },
      );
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
    const { user, scope } = await requirePermission("agenda", "DELETE");
    const id = parseId((await params).id);
    if (!id) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }
    const existing = await prisma.agendaEvent.findUnique({
      where: { id },
      select: { responsibleId: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 },
      );
    }
    const ctx = await buildScopeContext(user.id, scope);
    if (!isOwnerInScope(scope, existing.responsibleId, ctx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este evento." },
        { status: 403 },
      );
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
