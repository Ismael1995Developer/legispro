/**
 * CRUD de eventos avulsos da Agenda (Reunião/Perícia/Outro). Diferente do
 * fluxo antigo (que só criava direto no Google, sem persistir), o registro
 * local é sempre a fonte de verdade — o push ao Google é best-effort e nunca
 * impede salvar/editar/excluir localmente.
 *
 * Legispro: toda leitura e escrita é do escritório (`tenantId`); cliente e
 * processo vinculados precisam ser do mesmo escritório. Feature-025.8 trouxe
 * da Karine: cancelar tira do Google, reabrir republica, título sem prefixo
 * em evento nativo do Google e troca de agenda sem evento órfão.
 */

import { prisma } from "@/lib/prisma";
import {
  upsertCalendarEvent,
  createStandaloneEvent,
  deleteCalendarEvent,
  getGoogleStatus,
  type CalendarEventInput,
} from "@/lib/integracoes/google";
import { notifyAgendaEvent, type AgendaEventNotice } from "./notify";
import {
  AGENDA_CATEGORY_LABELS,
  agendaWhenLabel,
  type AgendaCategory,
} from "./labels";
import { syncReminders, cancelReminders } from "./reminder-repository";
import type {
  CreateAgendaEventInput,
  UpdateAgendaEventInput,
} from "./agenda-event-validation";
import { applyAgendaEventToAction } from "./action-sync";
import { assertActiveMembers } from "@/lib/tenant/assert-in-tenant";

export class AgendaEventError extends Error {
  constructor(
    message: string,
    public status = 404,
  ) {
    super(message);
  }
}

const NOTICE_KIND: Record<string, AgendaEventNotice["kind"]> = {
  REUNIAO: "reuniao",
  PERICIA: "pericia",
  OUTRO: "outro",
};

const responsibleSelect = {
  select: { id: true, name: true, email: true, avatar: true },
} as const;

function combineDateTime(dateYmd: string, timeHm: string): Date {
  return new Date(`${dateYmd}T${timeHm}:00-03:00`);
}

function buildStartEnd(input: {
  date: string;
  allDay: boolean;
  startTime?: string;
  endTime?: string;
}): { start: Date; end: Date | null } {
  const start = input.allDay
    ? combineDateTime(input.date, "12:00")
    : combineDateTime(input.date, input.startTime!);
  const end = input.allDay
    ? null
    : input.endTime
      ? combineDateTime(input.date, input.endTime)
      : new Date(start.getTime() + 3600_000);
  return { start, end };
}

/**
 * Título do evento no Google. Evento criado AQUI ganha o prefixo da
 * categoria ("[Reunião] ..."). Evento NATIVO do Google (origin=GOOGLE) vai
 * com o título como está: o título local é relido do Google a cada abertura
 * da Agenda, então prefixar fazia o prefixo acumular a cada edição
 * ("[Reunião] [Reunião] Almoço") e ainda renomeava o evento do usuário.
 */
export function summaryFor(
  category: string,
  title: string,
  origin: string = "INTERNO",
): string {
  if (origin === "GOOGLE") return title;
  const label = AGENDA_CATEGORY_LABELS[category as AgendaCategory] ?? category;
  return `[${label}] ${title}`;
}

/** Cria/atualiza o evento no Google de forma best-effort. Nunca lança. */
async function pushToGoogle(
  calendarInput: CalendarEventInput,
  tenantId: string,
  existingEventId: string | null,
  wantMeet: boolean,
  existingCalendarId: string | null = null,
): Promise<{
  googleEventId: string | null;
  googleCalendarId: string | null;
  meetLink: string | null;
  syncStatus: string;
  syncError: string | null;
}> {
  try {
    let googleEventId: string | null = null;
    let meetLink: string | null = null;

    if (!existingEventId && wantMeet) {
      const result = await createStandaloneEvent(calendarInput, tenantId);
      if (result) {
        googleEventId = result.id;
        meetLink = result.meetLink;
      }
    } else {
      googleEventId = await upsertCalendarEvent(
        calendarInput,
        tenantId,
        existingEventId,
        existingCalendarId,
      );
    }

    if (!googleEventId) {
      return {
        googleEventId: existingEventId,
        googleCalendarId: null,
        meetLink: null,
        syncStatus: "ERRO",
        syncError: "Google Agenda não conectado ou falha ao sincronizar.",
      };
    }

    const status = await getGoogleStatus(tenantId);
    return {
      googleEventId,
      googleCalendarId: status.calendarId,
      meetLink,
      syncStatus: "OK",
      syncError: null,
    };
  } catch (err) {
    return {
      googleEventId: existingEventId,
      googleCalendarId: null,
      meetLink: null,
      syncStatus: "ERRO",
      syncError: err instanceof Error ? err.message : "Falha ao sincronizar.",
    };
  }
}

/** SEC-003 — responsável e participantes precisam ter vínculo ATIVO com o
 * escritório. Sem isto, um id de usuário de outro escritório era aceito: a
 * resposta devolvia nome e e-mail dele e os lembretes iam para ele. Mesma
 * mensagem para "outro escritório" e "inexistente" (não revela o id). */
export const AGENDA_MEMBER_ERROR =
  "Responsável ou participante não pertence a este escritório";

async function assertAgendaMembers(
  tenantId: string,
  responsibleId: number | null | undefined,
  participantIds: ReadonlyArray<number>,
): Promise<void> {
  await assertActiveMembers(
    prisma,
    tenantId,
    [responsibleId, ...participantIds],
    AGENDA_MEMBER_ERROR,
  );
}

/** Fase 1.2D (MT-3) — `Client`/`Process` opcionais precisam do MESMO tenant
 * quando informados; FK sozinha não garante isso. */
async function assertSameTenantRelations(
  tenantId: string,
  clientId: number | null | undefined,
  processId: number | null | undefined,
): Promise<void> {
  if (clientId) {
    const client = await prisma.client.findFirst({
      where: { id: clientId, tenantId },
      select: { id: true },
    });
    if (!client) throw new AgendaEventError("Cliente não encontrado");
  }
  if (processId) {
    const process = await prisma.process.findFirst({
      where: { id: processId, tenantId },
      select: { id: true },
    });
    if (!process) throw new AgendaEventError("Processo não encontrado");
  }
}

export async function createAgendaEvent(
  input: CreateAgendaEventInput,
  tenantId: string,
  createdById: number,
) {
  await assertSameTenantRelations(tenantId, input.clientId, input.processId);
  const responsibleId = input.responsibleId ?? createdById;
  await assertAgendaMembers(tenantId, responsibleId, input.participantIds);
  const { start, end } = buildStartEnd(input);
  const online = input.modality === "online";

  const created = await prisma.agendaEvent.create({
    data: {
      tenantId,
      title: input.title,
      description: input.description || null,
      start,
      end,
      allDay: input.allDay,
      category: input.category,
      categorySource: "MANUAL",
      origin: "INTERNO",
      priority: input.priority,
      responsibleId,
      clientId: input.clientId ?? null,
      processId: input.processId ?? null,
      location: online ? "Online" : input.location || null,
      modality: input.modality,
      notes: input.notes || null,
      createdById,
      participants: input.participantIds.length
        ? { connect: input.participantIds.map((id) => ({ id })) }
        : undefined,
    },
    include: { responsible: responsibleSelect },
  });

  const calendarInput: CalendarEventInput = {
    summary: summaryFor(input.category, input.title),
    description: input.description || undefined,
    location: online ? "Online" : input.location || undefined,
    start,
    end,
    allDay: input.allDay,
    createMeet: online && input.createMeet,
  };
  const sync = await pushToGoogle(
    calendarInput,
    tenantId,
    null,
    online && input.createMeet,
  );

  const updated = await prisma.agendaEvent.update({
    where: { id: created.id },
    data: {
      googleEventId: sync.googleEventId,
      googleCalendarId: sync.googleCalendarId,
      lastSyncedAt: new Date(),
      syncStatus: sync.syncStatus,
      syncError: sync.syncError,
    },
    include: { responsible: responsibleSelect },
  });

  await notifyAgendaEvent({
    kind: NOTICE_KIND[input.category] ?? "outro",
    title: input.title,
    whenLabel: agendaWhenLabel(start, input.allDay),
    clientName: null,
    location: updated.location,
    extraTo: [updated.responsible?.email],
    googleSynced: sync.syncStatus === "OK",
  });

  await syncReminders("agendaEvent", created.id, start, input.reminderOffsets);

  return { ...updated, meetLink: sync.meetLink };
}

export async function updateAgendaEvent(
  id: number,
  tenantId: string,
  input: UpdateAgendaEventInput,
  actorId: number | null = null,
) {
  const existing = await prisma.agendaEvent.findFirst({
    where: { id, tenantId },
  });
  if (!existing) return null;

  await assertSameTenantRelations(tenantId, input.clientId, input.processId);
  await assertAgendaMembers(
    tenantId,
    input.responsibleId ?? null,
    input.participantIds,
  );
  const { start, end } = buildStartEnd(input);
  const online = input.modality === "online";

  await prisma.$transaction(async (tx) => {
    await tx.agendaEvent.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description || null,
        start,
        end,
        allDay: input.allDay,
        category: input.category,
        // Qualquer edição explícita passa a "travar" a categoria: um resync de
        // evento do Google nunca mais sobrescreve o que foi confirmado aqui.
        categorySource: "MANUAL",
        status: input.status,
        priority: input.priority,
        responsibleId: input.responsibleId ?? null,
        clientId: input.clientId ?? null,
        processId: input.processId ?? null,
        location: online ? "Online" : input.location || null,
        modality: input.modality,
        notes: input.notes || null,
        participants: { set: input.participantIds.map((pid) => ({ id: pid })) },
      },
    });
    await applyAgendaEventToAction(tx, id, tenantId, actorId);
  });

  // Cancelado sai do Google; qualquer outro status publica/atualiza (um
  // evento que estava cancelado volta a ser publicado).
  const syncData =
    input.status === "CANCELADO"
      ? await removeFromGoogle(existing, tenantId)
      : await (async () => {
          const sync = await pushToGoogle(
            {
              summary: summaryFor(input.category, input.title, existing.origin),
              description: input.description || undefined,
              location: online ? "Online" : input.location || undefined,
              start,
              end,
              allDay: input.allDay,
            },
            tenantId,
            existing.googleEventId,
            false,
            existing.googleCalendarId,
          );
          return {
            googleEventId: sync.googleEventId,
            googleCalendarId:
              sync.googleCalendarId ?? existing.googleCalendarId,
            syncStatus: sync.syncStatus,
            syncError: sync.syncError,
          };
        })();

  const result = await prisma.agendaEvent.update({
    where: { id },
    data: { ...syncData, lastSyncedAt: new Date() },
    include: { responsible: responsibleSelect },
  });

  if (input.status === "CONCLUIDO" || input.status === "CANCELADO") {
    await cancelReminders("agendaEvent", id);
  } else {
    await syncReminders("agendaEvent", id, start, input.reminderOffsets);
  }

  return result;
}

/**
 * Evento CANCELADO sai do Google Agenda (decisão de 05/11/2026 — antes
 * ficava lá como se fosse acontecer). Devolve os campos de sincronização a
 * gravar. Evento criado aqui perde o vínculo (se for reaberto, é publicado
 * de novo); evento nativo do Google mantém o id, para que reabri-lo
 * restaure o mesmo evento lá.
 */
async function removeFromGoogle(
  row: {
    origin: string;
    googleEventId: string | null;
    googleCalendarId: string | null;
  },
  tenantId: string,
): Promise<{
  googleEventId: string | null;
  googleCalendarId: string | null;
  syncStatus: string | null;
  syncError: string | null;
}> {
  if (!row.googleEventId) {
    return {
      googleEventId: null,
      googleCalendarId: row.googleCalendarId,
      syncStatus: null,
      syncError: null,
    };
  }
  const removed = await deleteCalendarEvent(
    row.googleEventId,
    tenantId,
    row.googleCalendarId,
  ).catch(() => false);
  if (!removed) {
    return {
      googleEventId: row.googleEventId,
      googleCalendarId: row.googleCalendarId,
      syncStatus: "ERRO",
      syncError:
        "Cancelado aqui, mas não foi possível remover do Google Agenda. Use Sincronizar agora.",
    };
  }
  const keepLink = row.origin === "GOOGLE";
  return {
    googleEventId: keepLink ? row.googleEventId : null,
    googleCalendarId: keepLink ? row.googleCalendarId : null,
    syncStatus: "OK",
    syncError: null,
  };
}

/** Remove do Google um evento já cancelado (re-tentativa do "Sincronizar
 * agora" quando a remoção falhou). Retorna true se saiu do Google. */
export async function removeCancelledAgendaEventFromGoogle(
  id: number,
  tenantId: string,
): Promise<boolean> {
  const row = await prisma.agendaEvent.findFirst({ where: { id, tenantId } });
  if (!row || row.status !== "CANCELADO") return false;
  const data = await removeFromGoogle(row, tenantId);
  await prisma.agendaEvent.update({
    where: { id },
    data: { ...data, lastSyncedAt: new Date() },
  });
  return data.syncStatus !== "ERRO";
}

/**
 * Republica no Google um evento já salvo. Usado pelo "Sincronizar agora"
 * (re-tenta os que falharam — só os criados aqui, origin=INTERNO) e ao
 * reabrir um evento cancelado pelo Kanban (`includeGoogleOrigin`: o evento
 * nativo do Google é restaurado lá). Retorna o id no Google, ou null.
 */
export async function resyncAgendaEventToGoogle(
  id: number,
  tenantId: string,
  { includeGoogleOrigin = false }: { includeGoogleOrigin?: boolean } = {},
): Promise<string | null> {
  const row = await prisma.agendaEvent.findFirst({ where: { id, tenantId } });
  if (!row) return null;
  if (row.origin !== "INTERNO" && !includeGoogleOrigin) return null;

  const sync = await pushToGoogle(
    {
      summary: summaryFor(row.category, row.title, row.origin),
      description: row.description || undefined,
      location: row.location || undefined,
      start: row.start,
      end: row.end,
      allDay: row.allDay,
    },
    tenantId,
    row.googleEventId,
    false,
    row.googleCalendarId,
  );
  await prisma.agendaEvent.update({
    where: { id },
    data: {
      googleEventId: sync.googleEventId,
      googleCalendarId: sync.googleCalendarId ?? row.googleCalendarId,
      lastSyncedAt: new Date(),
      syncStatus: sync.syncStatus,
      syncError: sync.syncError,
    },
  });
  return sync.syncStatus === "OK" ? sync.googleEventId : null;
}

/** Usada pelo Kanban (Fase 8) — move só o status, sem reenviar o formulário.
 * Fase 1.2D (MT-3) — `tenantId` obrigatório: confere o card no escritório. */
export async function updateAgendaEventStatus(
  id: number,
  tenantId: string,
  status: string,
  actorId: number | null = null,
) {
  const previous = await prisma.agendaEvent.findFirst({
    where: { id, tenantId },
    select: { status: true },
  });
  if (!previous) throw new AgendaEventError("Evento não encontrado");
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.agendaEvent.update({
      where: { id },
      data: { status },
    });
    await applyAgendaEventToAction(tx, id, tenantId, actorId);
    return row;
  });
  if (status === "CONCLUIDO" || status === "CANCELADO") {
    await cancelReminders("agendaEvent", id);
  }
  // Espelha no Google (best-effort: falha lá nunca desfaz o movimento).
  try {
    if (status === "CANCELADO") {
      await removeCancelledAgendaEventFromGoogle(id, tenantId);
    } else if (previous.status === "CANCELADO") {
      await resyncAgendaEventToGoogle(id, tenantId, {
        includeGoogleOrigin: true,
      });
    }
  } catch (err) {
    console.error("Kanban: status salvo, mas falha ao sincronizar:", err);
  }
  return updated;
}

export async function deleteAgendaEvent(
  id: number,
  tenantId: string,
): Promise<boolean> {
  const existing = await prisma.agendaEvent.findFirst({
    where: { id, tenantId },
    select: { googleEventId: true, googleCalendarId: true },
  });
  if (!existing) return false;
  if (existing.googleEventId) {
    await deleteCalendarEvent(
      existing.googleEventId,
      tenantId,
      existing.googleCalendarId,
    ).catch(() => false);
  }
  await cancelReminders("agendaEvent", id);
  await prisma.agendaEvent.delete({ where: { id } });
  return true;
}
