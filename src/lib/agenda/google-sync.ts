/**
 * Orquestra a sincronização dos compromissos do escritório com o Google Agenda,
 * de forma idempotente: cada registro guarda o `googleEventId`, então re-sincs
 * ATUALIZAM o evento em vez de duplicar.
 *
 * Uso restrito ao servidor. As funções de push são best-effort quando o Google
 * não está conectado (retornam null e não alteram o banco). As `pushAndNotify*`
 * também disparam o e-mail interno ao escritório.
 *
 * Fase 1.2E (MT-4) — `tenantId` obrigatório em toda função: fecha dois gaps
 * ao mesmo tempo — (1) a credencial do Google Agenda agora é por tenant
 * (`src/lib/integracoes/google.ts`), (2) os lookups de Deadline/Hearing/
 * Booking por `id` cru eram um IDOR real (qualquer id de QUALQUER tenant
 * conseguia disparar push/remoção no Google) — agora `findFirst` com o
 * tenant confirmado antes de qualquer chamada à API do Google.
 */

import { prisma } from "@/lib/prisma";
import {
  upsertCalendarEvent,
  deleteCalendarEvent,
  getGoogleStatus,
  type CalendarEventInput,
} from "@/lib/integracoes/google";
import { notifyAgendaEvent } from "./notify";

const processSel = {
  select: { processNumber: true, client: { select: { name: true } } },
};

function fmtDate(d: Date): string {
  return d.toLocaleDateString("pt-BR", { dateStyle: "short" } as never);
}
function fmtDateTime(d: Date): string {
  return d.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  } as never);
}

/** Combina "YYYY-MM-DD" + "HH:MM" num Date no fuso do Brasil (-03:00). */
function combineDateTime(dateYmd: string, timeHm: string): Date {
  const t = /^\d{2}:\d{2}$/.test(timeHm) ? timeHm : "09:00";
  return new Date(`${dateYmd}T${t}:00-03:00`);
}

/** Registra o resultado da sincronização: vínculo do evento + status/erro/hora. */
async function persist(
  model: "deadline" | "hearing" | "booking",
  id: number,
  tenantId: string,
  eventId: string | null,
): Promise<void> {
  const data = eventId
    ? {
        googleEventId: eventId,
        googleCalendarId: (await getGoogleStatus(tenantId)).calendarId,
        lastSyncedAt: new Date(),
        syncStatus: "OK",
        syncError: null,
      }
    : {
        lastSyncedAt: new Date(),
        syncStatus: "ERRO",
        syncError: "Google Agenda não conectado ou falha ao sincronizar.",
      };
  // A posse (tenant) já foi confirmada por quem chamou `persist` ao buscar o
  // registro (findFirst com o tenant) — o update por `id` cru aqui é seguro
  // pelo mesmo motivo de sempre: mesma requisição, sem TOCTOU.
  if (model === "deadline") {
    await prisma.deadline.update({ where: { id }, data });
  } else if (model === "hearing") {
    await prisma.hearing.update({ where: { id }, data });
  } else {
    await prisma.booking.update({ where: { id }, data });
  }
}

/* -------------------------- Construtores de evento ------------------------- */

type DeadlineWithProcess = {
  title: string;
  description: string | null;
  dueDate: Date;
  endDate: Date | null;
  allDay: boolean;
  googleEventId: string | null;
  process: { processNumber: string | null; client: { name: string } | null };
};
type HearingWithProcess = {
  type: string;
  notes: string | null;
  location: string | null;
  court: string | null;
  date: Date;
  endDate: Date | null;
  allDay: boolean;
  googleEventId: string | null;
  process: { processNumber: string | null; client: { name: string } | null };
};
type BookingRow = {
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  area: string | null;
  caseDescription: string | null;
  consultationType: string;
  preferredDate: string;
  preferredTime: string;
  googleEventId: string | null;
};

function deadlineEvent(d: DeadlineWithProcess): CalendarEventInput {
  return {
    summary: `[Prazo] ${d.title} — ${d.process.processNumber ?? "aguardando protocolo"}`,
    description: d.description ?? undefined,
    start: d.dueDate,
    end: d.endDate ?? undefined,
    allDay: d.allDay,
  };
}
function hearingEvent(h: HearingWithProcess): CalendarEventInput {
  return {
    summary: `[Audiência] ${h.type} — ${h.process.processNumber ?? "aguardando protocolo"}`,
    description: h.notes ?? undefined,
    location: h.location ?? h.court ?? undefined,
    start: h.date,
    end: h.endDate ?? undefined,
    allDay: h.allDay,
  };
}
function bookingEvent(b: BookingRow): CalendarEventInput {
  const tipo = b.consultationType === "online" ? "Online" : "Presencial";
  return {
    summary: `[Consulta] ${b.clientName}`,
    description:
      `${b.area ? `Área: ${b.area}\n` : ""}` +
      `Tipo: ${tipo}\n` +
      `Contato: ${b.clientPhone} · ${b.clientEmail}` +
      `${b.caseDescription ? `\n\n${b.caseDescription}` : ""}`,
    location: b.consultationType === "online" ? "Online" : undefined,
    start: combineDateTime(b.preferredDate, b.preferredTime),
    allDay: false,
  };
}

/* ------------------------------- Prazos ------------------------------ */

export async function syncDeadline(
  id: number,
  tenantId: string,
): Promise<string | null> {
  const d = await prisma.deadline.findFirst({
    where: { id, process: { tenantId } },
    include: { process: processSel },
  });
  if (!d) return null;
  const eventId = await upsertCalendarEvent(
    deadlineEvent(d),
    tenantId,
    d.googleEventId,
  );
  await persist("deadline", id, tenantId, eventId);
  return eventId;
}

/** Cria/atualiza o evento e avisa o escritório. Usado ao criar um prazo. */
export async function pushAndNotifyDeadline(
  id: number,
  tenantId: string,
): Promise<void> {
  const d = await prisma.deadline.findFirst({
    where: { id, process: { tenantId } },
    include: { process: processSel },
  });
  if (!d) return;
  const eventId = await upsertCalendarEvent(
    deadlineEvent(d),
    tenantId,
    d.googleEventId,
  );
  await persist("deadline", id, tenantId, eventId);
  await notifyAgendaEvent({
    kind: "prazo",
    title: d.title,
    whenLabel: fmtDate(d.dueDate),
    processNumber: d.process.processNumber,
    clientName: d.process.client?.name ?? null,
    googleSynced: Boolean(eventId),
  });
}

export async function removeDeadlineEvent(
  id: number,
  tenantId: string,
): Promise<void> {
  const d = await prisma.deadline.findFirst({
    where: { id, process: { tenantId } },
    select: { googleEventId: true },
  });
  if (d?.googleEventId) await deleteCalendarEvent(d.googleEventId, tenantId);
}

/* ----------------------------- Audiências ---------------------------- */

export async function syncHearing(
  id: number,
  tenantId: string,
): Promise<string | null> {
  const h = await prisma.hearing.findFirst({
    where: { id, process: { tenantId } },
    include: { process: processSel },
  });
  if (!h) return null;
  const eventId = await upsertCalendarEvent(
    hearingEvent(h),
    tenantId,
    h.googleEventId,
  );
  await persist("hearing", id, tenantId, eventId);
  return eventId;
}

/** Cria/atualiza o evento e avisa o escritório. Usado ao criar uma audiência. */
export async function pushAndNotifyHearing(
  id: number,
  tenantId: string,
): Promise<void> {
  const h = await prisma.hearing.findFirst({
    where: { id, process: { tenantId } },
    include: {
      process: processSel,
      responsible: { select: { email: true } },
    },
  });
  if (!h) return;
  const eventId = await upsertCalendarEvent(
    hearingEvent(h),
    tenantId,
    h.googleEventId,
  );
  await persist("hearing", id, tenantId, eventId);
  await notifyAgendaEvent({
    kind: "audiencia",
    title: h.type,
    whenLabel: fmtDateTime(h.date),
    processNumber: h.process.processNumber,
    clientName: h.process.client?.name ?? null,
    location: h.location ?? h.court ?? null,
    extraTo: [h.responsible?.email],
    googleSynced: Boolean(eventId),
  });
}

export async function removeHearingEvent(
  id: number,
  tenantId: string,
): Promise<void> {
  const h = await prisma.hearing.findFirst({
    where: { id, process: { tenantId } },
    select: { googleEventId: true },
  });
  if (h?.googleEventId) await deleteCalendarEvent(h.googleEventId, tenantId);
}

/* --------------------------- Agendamentos ---------------------------- */

export async function syncBooking(
  id: number,
  tenantId: string,
): Promise<string | null> {
  const b = await prisma.booking.findFirst({ where: { id, tenantId } });
  if (!b) return null;
  const eventId = await upsertCalendarEvent(
    bookingEvent(b),
    tenantId,
    b.googleEventId,
  );
  await persist("booking", id, tenantId, eventId);
  return eventId;
}

/** Cria/atualiza o evento e avisa o escritório. Usado ao CONFIRMAR um agendamento. */
export async function pushAndNotifyBooking(
  id: number,
  tenantId: string,
): Promise<void> {
  const b = await prisma.booking.findFirst({ where: { id, tenantId } });
  if (!b) return;
  const eventId = await upsertCalendarEvent(
    bookingEvent(b),
    tenantId,
    b.googleEventId,
  );
  await persist("booking", id, tenantId, eventId);
  await notifyAgendaEvent({
    kind: "agendamento",
    title: b.clientName,
    whenLabel: `${fmtDate(combineDateTime(b.preferredDate, b.preferredTime))} às ${b.preferredTime}`,
    clientName: b.clientName,
    location: b.consultationType === "online" ? "Online" : "Presencial",
    googleSynced: Boolean(eventId),
  });
}

export async function removeBookingEvent(
  id: number,
  tenantId: string,
): Promise<void> {
  const b = await prisma.booking.findFirst({
    where: { id, tenantId },
    select: { googleEventId: true },
  });
  if (b?.googleEventId) await deleteCalendarEvent(b.googleEventId, tenantId);
}

/* ------------------------------ Batch -------------------------------- */

/**
 * Sincroniza tudo que está em aberto (prazos não concluídos, audiências
 * agendadas e agendamentos confirmados) DE UM tenant. Idempotente. Retorna a
 * contagem.
 */
export async function syncAllToGoogle(tenantId: string): Promise<{
  created: number;
  updated: number;
  failed: number;
}> {
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const [deadlines, hearings, bookings] = await Promise.all([
    prisma.deadline.findMany({
      where: {
        completedAt: null,
        dueDate: { gte: today },
        process: { tenantId },
      },
      select: { id: true, googleEventId: true },
      take: 250,
    }),
    prisma.hearing.findMany({
      where: {
        status: "agendada",
        date: { gte: today },
        process: { tenantId },
      },
      select: { id: true, googleEventId: true },
      take: 250,
    }),
    prisma.booking.findMany({
      where: { status: "CONFIRMADO", tenantId },
      select: { id: true, googleEventId: true },
      take: 250,
    }),
  ]);

  let created = 0;
  let updated = 0;
  let failed = 0;

  const run = async (
    rows: { id: number; googleEventId: string | null }[],
    fn: (id: number, tenantId: string) => Promise<string | null>,
  ) => {
    for (const row of rows) {
      const had = Boolean(row.googleEventId);
      const eventId = await fn(row.id, tenantId);
      if (!eventId) failed++;
      else if (had) updated++;
      else created++;
    }
  };

  await run(deadlines, syncDeadline);
  await run(hearings, syncHearing);
  await run(bookings, syncBooking);

  return { created, updated, failed };
}
