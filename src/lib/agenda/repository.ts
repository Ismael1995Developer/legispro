/**
 * Agenda consolidada do escritório — prazos (não concluídos) + audiências
 * (agendadas) num fluxo único ordenado por data. Base para a tela de Agenda e,
 * futuramente, para a sincronização com o Google Agenda.
 */

import { prisma } from "@/lib/prisma";
import { computeDeadlineStatus } from "@/lib/processos/deadline-status";
import { getUpcomingGoogleEvents } from "@/lib/integracoes/google";

export interface ProcessAgendaItem {
  kind: "prazo" | "audiencia";
  id: number;
  date: string; // ISO
  title: string;
  status: string;
  processId: number;
  processNumber: string;
  clientName: string | null;
  location: string | null;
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
}

export type AgendaItem =
  | ProcessAgendaItem
  | GoogleAgendaItem
  | BookingAgendaItem;

/** Combina "YYYY-MM-DD" + "HH:MM" num ISO no fuso do Brasil (-03:00). */
function bookingIso(dateYmd: string, timeHm: string): string {
  const t = /^\d{2}:\d{2}$/.test(timeHm) ? timeHm : "09:00";
  const d = new Date(`${dateYmd}T${t}:00-03:00`);
  return isNaN(d.getTime()) ? new Date(dateYmd).toISOString() : d.toISOString();
}

const processSel = {
  select: { processNumber: true, client: { select: { name: true } } },
};

export async function getAgenda(): Promise<AgendaItem[]> {
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const [deadlines, hearings, bookings, googleEvents] = await Promise.all([
    prisma.deadline.findMany({
      where: { completedAt: null },
      orderBy: { dueDate: "asc" },
      take: 100,
      include: { process: processSel },
    }),
    prisma.hearing.findMany({
      where: { status: "agendada", date: { gte: today } },
      orderBy: { date: "asc" },
      take: 100,
      include: { process: processSel },
    }),
    prisma.booking.findMany({
      where: {
        status: { in: ["NOVO", "CONFIRMADO"] },
        preferredDate: { gte: today.toISOString().slice(0, 10) },
      },
      orderBy: { preferredDate: "asc" },
      take: 100,
    }),
    getUpcomingGoogleEvents(),
  ]);

  // Eventos que ESTE sistema criou no Google (espelhos) não devem aparecer duas
  // vezes: filtramos os que já correspondem a um prazo/audiência/agendamento.
  const mirroredIds = new Set(
    [...deadlines, ...hearings, ...bookings]
      .map((r) => r.googleEventId)
      .filter((id): id is string => Boolean(id)),
  );
  const externalGoogleEvents = googleEvents.filter(
    (e) => !mirroredIds.has(e.id),
  );

  const items: AgendaItem[] = [
    ...deadlines.map((d) => ({
      kind: "prazo" as const,
      id: d.id,
      date: d.dueDate.toISOString(),
      title: d.title,
      status: computeDeadlineStatus(d.dueDate, d.completedAt, now),
      processId: d.processId,
      processNumber: d.process.processNumber,
      clientName: d.process.client?.name ?? null,
      location: null,
    })),
    ...hearings.map((h) => ({
      kind: "audiencia" as const,
      id: h.id,
      date: h.date.toISOString(),
      title: h.type,
      status: h.status,
      processId: h.processId,
      processNumber: h.process.processNumber,
      clientName: h.process.client?.name ?? null,
      location: h.location ?? null,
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
    })),
    ...externalGoogleEvents.map((event) => ({
      kind: "google_event" as const,
      id: event.id,
      date: event.start,
      title: event.title,
      status: "google" as const,
      processId: null,
      processNumber: null,
      clientName: null,
      location: event.location,
      htmlLink: event.htmlLink,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return items;
}
