import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  isOwnerInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { activeMemberOf } from "@/lib/tenant/assert-in-tenant";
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
    const { user, scope, tenant } = await requireTenantPermission(
      "agenda",
      "VIEW",
    );
    const id = parseId((await params).id);
    if (!id) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }
    const found = await prisma.agendaEvent.findFirst({
      where: { id, tenantId: tenant.tenantId },
      include: {
        // SEC-003: nome e e-mail só de membros ativos deste escritório, mesmo
        // que um vínculo antigo aponte para usuário de outro.
        responsible: {
          select: {
            id: true,
            name: true,
            email: true,
            tenantMemberships: {
              where: { tenantId: tenant.tenantId, active: true },
              select: { userId: true },
              take: 1,
            },
          },
        },
        participants: {
          where: activeMemberOf(tenant.tenantId),
          select: { id: true, name: true, email: true },
        },
        client: { select: { id: true, name: true } },
        process: { select: { id: true, processNumber: true } },
        reminders: {
          where: { status: { in: ["PENDING", "SENT"] } },
          select: { offsetMinutes: true },
        },
      },
    });
    const event = found && {
      ...found,
      responsible:
        found.responsible && found.responsible.tenantMemberships.length > 0
          ? {
              id: found.responsible.id,
              name: found.responsible.name,
              email: found.responsible.email,
            }
          : null,
    };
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
    const { user, scope, tenant } = await requireTenantPermission(
      "agenda",
      "EDIT",
    );
    const id = parseId((await params).id);
    if (!id) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }

    const existing = await prisma.agendaEvent.findFirst({
      where: { id, tenantId: tenant.tenantId },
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

    const updated = await updateAgendaEvent(
      id,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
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
    const { user, scope, tenant } = await requireTenantPermission(
      "agenda",
      "DELETE",
    );
    const id = parseId((await params).id);
    if (!id) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }
    const existing = await prisma.agendaEvent.findFirst({
      where: { id, tenantId: tenant.tenantId },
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
    const ok = await deleteAgendaEvent(id, tenant.tenantId);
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
