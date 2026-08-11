/** Selects/includes e mapeador de AgendaEvent compartilhados entre
 * `repository.ts` (leitura da Agenda) e `google-shadow.ts` (upsert de
 * eventos importados do Google) — mesma forma de linha, um só mapeador. */

import type { AgendaEventItem } from "./repository";

export const processSel = {
  select: {
    processNumber: true,
    client: { select: { id: true, name: true } },
  },
} as const;

export const agendaEventInclude = {
  process: processSel,
  client: { select: { name: true } },
  responsible: { select: { name: true } },
  _count: { select: { reminders: true } },
} as const;

type AgendaEventRow = {
  id: number;
  title: string;
  description: string | null;
  start: Date;
  end: Date | null;
  allDay: boolean;
  status: string;
  category: string;
  categorySource: string;
  origin: string;
  priority: string;
  responsibleId: number | null;
  clientId: number | null;
  processId: number | null;
  location: string | null;
  modality: string | null;
  process: {
    processNumber: string | null;
    client: { id: number; name: string } | null;
  } | null;
  client: { name: string } | null;
  responsible: { name: string } | null;
  _count?: { reminders: number };
};

export function toAgendaEventItem(e: AgendaEventRow): AgendaEventItem {
  return {
    kind: "agenda_event",
    id: e.id,
    date: e.start.toISOString(),
    title: e.title,
    status: e.status,
    processId: e.processId,
    processNumber: e.process?.processNumber ?? null,
    clientId: e.clientId ?? e.process?.client?.id ?? null,
    clientName: e.client?.name ?? e.process?.client?.name ?? null,
    location: e.location,
    description: e.description,
    allDay: e.allDay,
    endDate: e.end ? e.end.toISOString() : null,
    category: e.category,
    categorySource: e.categorySource,
    origin: e.origin,
    priority: e.priority,
    responsibleId: e.responsibleId,
    responsibleName: e.responsible?.name ?? null,
    modality: (e.modality as "online" | "presencial" | null) ?? null,
    meetLink: null,
    htmlLink: null,
    hasReminder: Boolean(e._count && e._count.reminders > 0),
  };
}
