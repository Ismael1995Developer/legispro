/**
 * Leitura e movimentação de cards do Kanban operacional. Reaproveita os
 * mesmos 4 modelos da Agenda (Deadline/Hearing/Booking/AgendaEvent), mas sem
 * os filtros de "só o que está em aberto e no futuro" usados em
 * `getAgenda()` — o Kanban precisa mostrar Concluído/Cancelado também.
 * Reunião nunca entra (ver `isKanbanEligibleCategory`).
 *
 * Usa um shape próprio (`KanbanCardItem`), não o `AgendaItem` de
 * `repository.ts`: lá, `status` guarda o status "legal" do item (ex.: prazo
 * vencido/próximo); aqui precisamos das 5 colunas do Kanban — são
 * significados diferentes, então ficam em tipos diferentes.
 */

import { prisma } from "@/lib/prisma";
import { isPastDateOnly } from "@/lib/datas";
import {
  pushAndNotifyBooking,
  reconcileBooking,
  reconcileDeadline,
  reconcileHearing,
} from "./google-sync";
import { processSel, agendaEventInclude } from "./repository-shared";
import { hideForeignResponsibles } from "./member-redaction";
import {
  deadlineStatusToKanban,
  hearingStatusToKanban,
  bookingStatusToKanban,
  bookingUrgencyToPriority,
  kanbanStatusToDeadlineUpdate,
  kanbanStatusToHearingUpdate,
  kanbanStatusToBookingUpdate,
} from "./kanban-status";
import { updateAgendaEventStatus } from "./agenda-event-repository";
import type { AgendaStatus } from "./labels";

const TAKE = 300;

export interface KanbanCardItem {
  kind: "prazo" | "audiencia" | "agendamento" | "agenda_event";
  id: number;
  title: string;
  date: string; // ISO
  kanbanStatus: AgendaStatus;
  priority: string;
  category: string | null;
  origin: string;
  processId: number | null;
  processNumber: string | null;
  clientId: number | null;
  clientName: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
  isLate: boolean;
}

/** Fase 1.2D (MT-3) — `tenantId` obrigatório em toda fonte, mesmo padrão de
 * `getAgenda()`: Deadline/Hearing via `process: { tenantId }` (relação
 * sempre obrigatória, nunca opcional), Booking/AgendaEvent via `tenantId`
 * direto. */
/** Concluídos/cancelados só aparecem no Kanban dentro desta janela (dias). */
export const KANBAN_TERMINAL_WINDOW_DAYS = 90;

/**
 * Feature-031.5 — o Kanban listava os 300 MAIS ANTIGOS de cada fonte, sem
 * filtro: com 300+ prazos já concluídos, nenhum prazo novo aparecia. Agora
 * traz tudo o que está EM ABERTO (qualquer data) mais os concluídos/cancelados
 * da janela recente, e corta pelos mais recentes.
 */
export async function getKanbanItems(
  tenantId: string,
  now: Date = new Date(),
): Promise<KanbanCardItem[]> {
  const since = new Date(
    now.getTime() - KANBAN_TERMINAL_WINDOW_DAYS * 86_400_000,
  );
  const notTerminal = { notIn: ["CONCLUIDO", "CANCELADO"] };
  const [deadlines, hearings, bookings, agendaEvents] = await Promise.all([
    prisma.deadline.findMany({
      where: {
        process: { tenantId },
        OR: [{ completedAt: null }, { completedAt: { gte: since } }],
      },
      orderBy: { dueDate: "desc" },
      take: TAKE,
      include: { process: processSel, responsible: { select: { name: true } } },
    }),
    prisma.hearing.findMany({
      where: {
        process: { tenantId },
        OR: [{ status: "agendada" }, { date: { gte: since } }],
      },
      orderBy: { date: "desc" },
      take: TAKE,
      include: { process: processSel, responsible: { select: { name: true } } },
    }),
    prisma.booking.findMany({
      where: {
        tenantId,
        OR: [{ status: notTerminal }, { createdAt: { gte: since } }],
      },
      orderBy: { createdAt: "desc" },
      take: TAKE,
    }),
    prisma.agendaEvent.findMany({
      where: {
        tenantId,
        category: { not: "REUNIAO" },
        OR: [{ status: notTerminal }, { start: { gte: since } }],
      },
      orderBy: { start: "desc" },
      take: TAKE,
      include: agendaEventInclude,
    }),
  ]);

  // A consulta pega os MAIS RECENTES (desc); a ordem de entrega continua
  // cronológica por fonte, como antes. Agendamentos seguem por criação desc.
  deadlines.reverse();
  hearings.reverse();
  agendaEvents.reverse();

  const items: KanbanCardItem[] = [
    ...deadlines.map((d) => ({
      kind: "prazo" as const,
      id: d.id,
      title: d.title,
      date: d.dueDate.toISOString(),
      kanbanStatus: deadlineStatusToKanban(d.completedAt),
      priority: d.priority,
      category: "PRAZO",
      origin: "INTERNO",
      processId: d.processId,
      processNumber: d.process.processNumber,
      clientId: d.process.client?.id ?? null,
      clientName: d.process.client?.name ?? null,
      responsibleId: d.responsibleId,
      responsibleName: d.responsible?.name ?? null,
      // Prazo é dia civil: atrasado só a partir do dia seguinte em SP.
      isLate: !d.completedAt && isPastDateOnly(d.dueDate, now),
    })),
    ...hearings.map((h) => ({
      kind: "audiencia" as const,
      id: h.id,
      title: h.type,
      date: h.date.toISOString(),
      kanbanStatus: hearingStatusToKanban(h.status),
      priority: h.priority,
      category: "AUDIENCIA",
      origin: "INTERNO",
      processId: h.processId,
      processNumber: h.process.processNumber,
      clientId: h.process.client?.id ?? null,
      clientName: h.process.client?.name ?? null,
      responsibleId: h.responsibleId,
      responsibleName: h.responsible?.name ?? null,
      isLate: h.status === "agendada" && h.date.getTime() < now.getTime(),
    })),
    ...bookings.map((b) => ({
      kind: "agendamento" as const,
      id: b.id,
      title: b.clientName,
      date: `${b.preferredDate}T${/^\d{2}:\d{2}$/.test(b.preferredTime) ? b.preferredTime : "09:00"}:00-03:00`,
      kanbanStatus: bookingStatusToKanban(b.status),
      priority: bookingUrgencyToPriority(b.urgency),
      category: "AGENDAMENTO",
      origin: "INTERNO",
      processId: null,
      processNumber: null,
      clientId: null,
      clientName: b.clientName,
      responsibleId: null,
      responsibleName: b.lawyerName || null,
      isLate: false,
    })),
    ...agendaEvents.map((e) => ({
      kind: "agenda_event" as const,
      id: e.id,
      title: e.title,
      date: e.start.toISOString(),
      kanbanStatus: (e.status as AgendaStatus) ?? "A_FAZER",
      priority: e.priority,
      category: e.category,
      origin: e.origin,
      processId: e.processId,
      processNumber: e.process?.processNumber ?? null,
      clientId: e.clientId,
      clientName: e.client?.name ?? e.process?.client?.name ?? null,
      responsibleId: e.responsibleId,
      responsibleName: e.responsible?.name ?? null,
      isLate:
        !["CONCLUIDO", "CANCELADO"].includes(e.status) &&
        // Dia inteiro é dia civil; evento com hora é instante.
        (e.allDay
          ? isPastDateOnly(e.start, now)
          : e.start.getTime() < now.getTime()),
    })),
  ];

  // SEC-003: nome só de responsável com vínculo ativo no escritório.
  return hideForeignResponsibles(tenantId, items);
}

export interface MoveResult {
  ok: boolean;
  error?: string;
}

/**
 * Espelha no Google a mudança feita pelo Kanban, igual às rotas de edição
 * (prazo concluído sai, audiência não-agendada sai, agendamento cancelado
 * sai). Antes o Kanban só mexia no banco: o evento ficava no Google e voltava
 * duplicado como evento "do Google". Best-effort: falha no Google nunca
 * desfaz o movimento (Feature-025.8, da Karine).
 */
async function mirrorToGoogle(fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    console.error("Kanban: status salvo, mas falha ao sincronizar:", err);
  }
}

/** Aplica o novo status do Kanban no modelo nativo do card. Rejeita (ok:false)
 * quando a coluna de destino não é representável nesse tipo de item.
 *
 * Fase 1.2D (MT-3) — `tenantId` obrigatório: antes fazia `update({ where:
 * { id } })` cru para prazo/audiência/agendamento, sem NENHUMA checagem de
 * existência nem de tenant — qualquer usuário autenticado que soubesse um id
 * válido conseguia mover o card de outro tenant. Agora `updateMany({ where:
 * { id, ... tenant } })` e confere `count` antes de reportar sucesso. */
export async function moveKanbanItem(
  kind: KanbanCardItem["kind"],
  id: number,
  tenantId: string,
  targetStatus: AgendaStatus,
  actorId: number | null = null,
): Promise<MoveResult> {
  switch (kind) {
    case "prazo": {
      const data = kanbanStatusToDeadlineUpdate(targetStatus);
      if (!data) {
        return {
          ok: false,
          error: "Prazos só têm as colunas 'A fazer' e 'Concluído'.",
        };
      }
      const result = await prisma.deadline.updateMany({
        where: { id, process: { tenantId } },
        data,
      });
      if (result.count === 0) {
        return { ok: false, error: "Prazo não encontrado." };
      }
      await mirrorToGoogle(() => reconcileDeadline(id, tenantId));
      return { ok: true };
    }
    case "audiencia": {
      const data = kanbanStatusToHearingUpdate(targetStatus);
      if (!data) {
        return { ok: false, error: "Coluna não aplicável a audiências." };
      }
      const result = await prisma.hearing.updateMany({
        where: { id, process: { tenantId } },
        data,
      });
      if (result.count === 0) {
        return { ok: false, error: "Audiência não encontrada." };
      }
      await mirrorToGoogle(() => reconcileHearing(id, tenantId));
      return { ok: true };
    }
    case "agendamento": {
      const data = kanbanStatusToBookingUpdate(targetStatus);
      if (!data) {
        return { ok: false, error: "Coluna não aplicável a agendamentos." };
      }
      const previous = await prisma.booking.findFirst({
        where: { id, tenantId },
        select: { status: true },
      });
      const result = await prisma.booking.updateMany({
        where: { id, tenantId },
        data,
      });
      if (result.count === 0) {
        return { ok: false, error: "Agendamento não encontrado." };
      }
      // Confirmou agora pelo Kanban: publica no Google E avisa o escritório,
      // igual à tela de agendamento.
      const becameConfirmed =
        previous?.status !== "CONFIRMADO" && data.status === "CONFIRMADO";
      await mirrorToGoogle(() =>
        becameConfirmed
          ? pushAndNotifyBooking(id, tenantId)
          : reconcileBooking(id, tenantId),
      );
      return { ok: true };
    }
    case "agenda_event": {
      await updateAgendaEventStatus(id, tenantId, targetStatus, actorId);
      return { ok: true };
    }
    default:
      return { ok: false, error: "Tipo de item não suportado no Kanban." };
  }
}
