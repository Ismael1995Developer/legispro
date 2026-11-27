/**
 * Agenda consolidada do escritório — prazos (não concluídos) + audiências
 * (agendadas) num fluxo único ordenado por data. Base para a tela de Agenda e,
 * futuramente, para a sincronização com o Google Agenda.
 */

import { prisma } from "@/lib/prisma";
import { hideForeignResponsibles } from "./member-redaction";
import { computeDeadlineStatus } from "@/lib/processos/deadline-status";
import { pullGoogleShadows } from "./google-pull";
import { bookingUrgencyToPriority } from "./kanban-status";
import { dateKeyInSaoPaulo, startOfToday } from "@/lib/dashboard/date";
import {
  processSel,
  agendaEventInclude,
  toAgendaEventItem,
} from "./repository-shared";

export interface ProcessAgendaItem {
  kind: "prazo" | "audiencia";
  id: number;
  date: string; // ISO
  title: string;
  status: string;
  processId: number;
  processNumber: string | null;
  clientId: number;
  clientName: string | null;
  location: string | null;
  description: string | null;
  allDay: boolean;
  endDate: string | null;
  court: string | null;
  priority: string;
  responsibleId: number | null;
  responsibleName: string | null;
}

export interface GoogleAgendaItem {
  kind: "google_event";
  id: string;
  date: string; // ISO ou YYYY-MM-DD para evento de dia inteiro
  title: string;
  status: "google";
  processId: null;
  processNumber: null;
  clientName: null;
  location: string | null;
  description: string | null;
  allDay: boolean;
  endDate: string | null;
  meetLink: string | null;
  eventType: string | null;
  htmlLink: string | null;
}

export interface BookingAgendaItem {
  kind: "agendamento";
  id: number;
  date: string; // ISO (preferredDate + preferredTime)
  title: string; // nome do cliente
  status: string; // NOVO | CONFIRMADO
  processId: null;
  processNumber: null;
  clientName: string;
  location: string | null; // Online | Presencial
  area: string | null;
  description: string | null;
  allDay: boolean;
  endDate: string | null;
  modality: "online" | "presencial";
  phone: string | null;
  email: string | null;
  priority: string;
}

export interface AgendaEventItem {
  kind: "agenda_event";
  id: number;
  date: string; // ISO (start)
  title: string;
  status: string; // A_FAZER | EM_ANDAMENTO | AGUARDANDO | CONCLUIDO | CANCELADO
  processId: number | null;
  processNumber: string | null;
  clientId: number | null;
  clientName: string | null;
  location: string | null;
  description: string | null;
  allDay: boolean;
  endDate: string | null;
  category: string; // uma das categorias de evento avulso, ou qualquer uma das 7 se origin=GOOGLE
  categorySource: string; // AUTO | MANUAL
  origin: string; // INTERNO | GOOGLE
  priority: string;
  responsibleId: number | null;
  responsibleName: string | null;
  modality: "online" | "presencial" | null;
  meetLink: null; // reservado; eventos avulsos não guardam o link separadamente hoje
  htmlLink: null;
  hasReminder: boolean;
}

export type AgendaItem =
  | ProcessAgendaItem
  | GoogleAgendaItem
  | BookingAgendaItem
  | AgendaEventItem;

/** Combina "YYYY-MM-DD" + "HH:MM" num ISO no fuso do Brasil (-03:00). */
function bookingIso(dateYmd: string, timeHm: string): string {
  const t = /^\d{2}:\d{2}$/.test(timeHm) ? timeHm : "09:00";
  const d = new Date(`${dateYmd}T${t}:00-03:00`);
  return isNaN(d.getTime()) ? new Date(dateYmd).toISOString() : d.toISOString();
}

/**
 * Fase 1.2D (MT-3) — `tenantId` obrigatório, sempre o PRIMEIRO parâmetro:
 * cada fonte é filtrada pelo tenant ativo NA QUERY (Deadline/Hearing via
 * `process: { tenantId }` — `processId` é obrigatório nos dois models, a
 * relação nunca é opcional, então não há risco de excluir linha por engano
 * como em `FinancialEntry`; Booking/AgendaEvent via `tenantId` direto) —
 * nunca buscar global e filtrar depois em JS.
 *
 * Feature-025.8 — a leitura do Google mora em `google-pull.ts` (por tenant):
 * grava só sombra que mudou, retira a apagada no Google e não duplica o que
 * o próprio sistema publicou.
 *
 * Fase 1.2E (MT-4) — `getUpcomingGoogleEvents(tenantId)` agora também é por
 * tenant: a conexão Google Agenda (credenciais/refresh token) passou a
 * viver em `Setting` com `tenantId`, fechando o gap documentado em
 * `docs/legispro/MT3_AGENDA_SECURITY.md` (ver `MT4_INTEGRATIONS_SECURITY.md`
 * para o antes/depois completo).
 */
export async function getAgenda(
  tenantId: string,
  clientId?: number,
): Promise<AgendaItem[]> {
  const now = new Date();
  const today = startOfToday(now);
  const todayKey = dateKeyInSaoPaulo(now);

  const [deadlines, hearings, bookings, internalAgendaEvents, googlePull] =
    await Promise.all([
      prisma.deadline.findMany({
        where: { completedAt: null, process: { tenantId } },
        orderBy: { dueDate: "asc" },
        take: 100,
        include: {
          process: processSel,
          responsible: { select: { name: true } },
        },
      }),
      prisma.hearing.findMany({
        where: {
          status: "agendada",
          date: { gte: today },
          process: { tenantId },
        },
        orderBy: { date: "asc" },
        take: 100,
        include: {
          process: processSel,
          responsible: { select: { name: true } },
        },
      }),
      prisma.booking.findMany({
        where: {
          tenantId,
          status: { in: ["NOVO", "CONFIRMADO"] },
          preferredDate: { gte: todayKey },
        },
        orderBy: { preferredDate: "asc" },
        take: 100,
      }),
      // Eventos do escritório. Prazo (inclusive o espelho da ação) entra
      // mesmo vencido — igual ao prazo do processo. O resto só de hoje em diante.
      prisma.agendaEvent.findMany({
        where: {
          tenantId,
          origin: "INTERNO",
          status: { notIn: ["CONCLUIDO", "CANCELADO"] },
          OR: [{ start: { gte: today } }, { category: "PRAZO" }],
        },
        orderBy: { start: "asc" },
        take: 100,
        include: agendaEventInclude,
      }),
      // Google Agenda → sombras, por escritório (ver google-pull.ts).
      pullGoogleShadows(tenantId, now),
    ]);

  const { shadowedRows, untouchedShadows, fallbackGoogleEvents } = googlePull;

  const items: AgendaItem[] = [
    ...deadlines.map((d) => ({
      kind: "prazo" as const,
      id: d.id,
      date: d.dueDate.toISOString(),
      title: d.title,
      status: computeDeadlineStatus(d.dueDate, d.completedAt, now),
      processId: d.processId,
      processNumber: d.process.processNumber,
      clientId: d.process.client.id,
      clientName: d.process.client?.name ?? null,
      location: null,
      description: d.description ?? null,
      allDay: d.allDay,
      endDate: d.endDate ? d.endDate.toISOString() : null,
      court: null,
      priority: d.priority,
      responsibleId: d.responsibleId,
      responsibleName: d.responsible?.name ?? null,
    })),
    ...hearings.map((h) => ({
      kind: "audiencia" as const,
      id: h.id,
      date: h.date.toISOString(),
      title: h.type,
      status: h.status,
      processId: h.processId,
      processNumber: h.process.processNumber,
      clientId: h.process.client.id,
      clientName: h.process.client?.name ?? null,
      location: h.location ?? null,
      description: h.notes ?? null,
      allDay: h.allDay,
      endDate: (
        h.endDate ?? new Date(h.date.getTime() + 3600_000)
      ).toISOString(),
      court: h.court ?? null,
      priority: h.priority,
      responsibleId: h.responsibleId,
      responsibleName: h.responsible?.name ?? null,
    })),
    ...bookings.map((b) => ({
      kind: "agendamento" as const,
      id: b.id,
      date: bookingIso(b.preferredDate, b.preferredTime),
      title: b.clientName,
      status: b.status,
      processId: null,
      processNumber: null,
      clientName: b.clientName,
      location: b.consultationType === "online" ? "Online" : "Presencial",
      area: b.area,
      description: b.caseDescription ?? null,
      allDay: false,
      endDate: null,
      modality: (b.consultationType === "online" ? "online" : "presencial") as
        | "online"
        | "presencial",
      phone: b.clientPhone ?? null,
      email: b.clientEmail ?? null,
      priority: bookingUrgencyToPriority(b.urgency),
    })),
    ...internalAgendaEvents.map(toAgendaEventItem),
    ...shadowedRows.map(toAgendaEventItem),
    ...untouchedShadows.map(toAgendaEventItem),
    ...fallbackGoogleEvents.map((event) => ({
      kind: "google_event" as const,
      id: event.id,
      date: event.start,
      title: event.title,
      status: "google" as const,
      processId: null,
      processNumber: null,
      clientName: null,
      location: event.location,
      description: event.description,
      allDay: event.allDay,
      endDate: event.end,
      meetLink: event.meetLink,
      eventType: event.eventType,
      htmlLink: event.htmlLink,
    })),
  ];

  const scopedItems = clientId
    ? items.filter((item) => "clientId" in item && item.clientId === clientId)
    : items;
  // SEC-003: nome só de responsável com vínculo ativo no escritório.
  return (await hideForeignResponsibles(tenantId, scopedItems)).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}
