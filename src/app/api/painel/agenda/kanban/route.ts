import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { getKanbanItems, moveKanbanItem } from "@/lib/agenda/kanban-repository";
import { AGENDA_STATUSES } from "@/lib/agenda/labels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/agenda/kanban — todos os cards operacionais (sem Reunião).
 * Visão agregada: `agenda:VIEW` controla a TELA (ver "REGRA DA TELA" da
 * rodada RBAC). A ação de mover cada card é gated pelo recurso real — ver
 * PATCH abaixo. */
export async function GET() {
  try {
    await requirePermission("agenda", "VIEW");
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

/**
 * Mapa `kind` do Kanban → recurso REAL do catálogo RBAC (Rodada RBAC
 * AÇÃO+ESCOPO). Antes, mover QUALQUER card só exigia `agenda:EDIT` — a tela
 * agregadora virava um bypass: um usuário sem `appointments:EDIT` conseguia
 * mover um agendamento só porque tinha `agenda:EDIT`. Agora cada `kind` exige
 * a permissão do recurso que ele realmente representa, com o mesmo escopo
 * (ASSIGNED/DEPARTMENT/ALL) já aplicado nas telas dedicadas de cada um.
 */
const KIND_RESOURCE = {
  prazo: "deadlines",
  audiencia: "hearings",
  agendamento: "appointments",
  agenda_event: "agenda",
} as const;

async function fetchResponsibleId(
  kind: keyof typeof KIND_RESOURCE,
  id: number,
): Promise<number | null | undefined> {
  switch (kind) {
    case "prazo": {
      const row = await prisma.deadline.findUnique({
        where: { id },
        select: { responsibleId: true },
      });
      return row?.responsibleId;
    }
    case "audiencia": {
      const row = await prisma.hearing.findUnique({
        where: { id },
        select: { responsibleId: true },
      });
      return row?.responsibleId;
    }
    case "agendamento": {
      const row = await prisma.booking.findUnique({
        where: { id },
        select: { lawyerId: true },
      });
      return row?.lawyerId;
    }
    case "agenda_event": {
      const row = await prisma.agendaEvent.findUnique({
        where: { id },
        select: { responsibleId: true },
      });
      return row?.responsibleId;
    }
  }
}

/** PATCH /api/painel/agenda/kanban — move um card para outra coluna. */
export async function PATCH(req: NextRequest) {
  try {
    const parsed = moveSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const { kind, id, status } = parsed.data;
    const resource = KIND_RESOURCE[kind];

    const { user, scope } = await requirePermission(resource, "EDIT");

    const responsibleId = await fetchResponsibleId(kind, id);
    if (responsibleId === undefined) {
      return NextResponse.json(
        { error: "Item não encontrado." },
        { status: 404 },
      );
    }
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, responsibleId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este item." },
        { status: 403 },
      );
    }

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
