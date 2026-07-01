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

export type AgendaItem = ProcessAgendaItem | GoogleAgendaItem;

const processSel = {
  select: { processNumber: true, client: { select: { name: true } } },
};

export async function getAgenda(): Promise<AgendaItem[]> {
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const [deadlines, hearings, googleEvents] = await Promise.all([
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
    getUpcomingGoogleEvents(),
  ]);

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
    ...googleEvents.map((event) => ({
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
