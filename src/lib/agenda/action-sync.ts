/**
 * Prazo da ação (`LegalAction.dueDate`) e o evento da Agenda são o mesmo
 * compromisso. Gravar o prazo na ação cria ou atualiza o evento, já com
 * cliente e processo. Concluir ou cancelar o evento move a ação; concluir
 * a ação tira o compromisso da Agenda e, com ele, do dashboard.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import type { DbClient } from "@/lib/db-transaction";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { cancelReminders } from "./reminder-repository";

const TERMINAL_STAGE_KEYS: readonly string[] = TERMINAL_ACTION_STAGE_KEYS;

export class ActionAgendaSyncError extends Error {
  status = 400;
}

/** Coluna da Agenda a partir da etapa da ação, sem derrubar "em andamento". */
export function agendaStatusForActionStage(
  stageKey: string,
  current: string | null,
): string {
  if (stageKey === "CONCLUIDA") return "CONCLUIDO";
  if (stageKey === "CANCELADA") return "CANCELADO";
  if (!current || current === "CONCLUIDO" || current === "CANCELADO") {
    return "A_FAZER";
  }
  return current;
}

const actionSelect = {
  id: true,
  tenantId: true,
  title: true,
  description: true,
  dueDate: true,
  priority: true,
  clientId: true,
  processId: true,
  responsibleId: true,
  createdById: true,
  workflowInstanceId: true,
  stageId: true,
  stage: { select: { key: true, pipelineId: true } },
} satisfies Prisma.LegalActionSelect;

/**
 * Cria ou atualiza o evento da ação. Sem prazo, o evento aberto é cancelado
 * (sai da Agenda e do dashboard). Idempotente: no máximo um evento por ação.
 */
export async function mirrorLegalActionOnAgenda(
  actionId: number,
  tenantId: string,
  db: DbClient = prisma,
): Promise<void> {
  const action = await db.legalAction.findFirst({
    where: { id: actionId, tenantId },
    select: actionSelect,
  });
  if (!action?.tenantId) return;

  const existing = await db.agendaEvent.findFirst({
    where: { legalActionId: action.id, tenantId },
    select: { id: true, status: true },
  });

  if (!action.dueDate) {
    if (existing && !["CONCLUIDO", "CANCELADO"].includes(existing.status)) {
      await db.agendaEvent.update({
        where: { id: existing.id },
        data: { status: "CANCELADO" },
      });
      await cancelReminders("agendaEvent", existing.id, db);
    }
    return;
  }

  const status = agendaStatusForActionStage(
    action.stage.key,
    existing?.status ?? null,
  );
  const data = {
    title: action.title,
    description: action.description,
    start: action.dueDate,
    end: null,
    allDay: true,
    category: "PRAZO",
    status,
    priority: action.priority,
    responsibleId: action.responsibleId,
    clientId: action.clientId,
    processId: action.processId,
  };

  // BUG-003: upsert pela chave única `legalActionId` (INSERT ... ON
  // CONFLICT no Postgres). Antes era busca-e-cria: dois salvamentos
  // simultâneos da mesma ação batiam no UNIQUE (P2002 → 500).
  const eventId = (
    await db.agendaEvent.upsert({
      where: { legalActionId: action.id },
      update: data,
      create: {
        ...data,
        tenantId: action.tenantId,
        categorySource: "AUTO",
        origin: "INTERNO",
        legalActionId: action.id,
        createdById: action.createdById,
      },
      select: { id: true },
    })
  ).id;

  if (status === "CONCLUIDO" || status === "CANCELADO") {
    await cancelReminders("agendaEvent", eventId, db);
  }
}

async function stageIdByKey(
  db: DbClient,
  tenantId: string,
  pipelineId: number,
  key: string,
): Promise<number> {
  const stage = await db.legalActionStage.findFirst({
    where: { tenantId, pipelineId, key, active: true },
    select: { id: true },
  });
  if (!stage) {
    throw new ActionAgendaSyncError(
      `A etapa ${key} deste fluxo de ações não está disponível.`,
    );
  }
  return stage.id;
}

async function moveActionToStage(
  db: DbClient,
  action: { id: number; stageId: number },
  stageId: number,
  tenantId: string,
  actorId: number | null,
): Promise<void> {
  if (action.stageId === stageId) return;
  const moved = await db.legalAction.updateMany({
    where: { id: action.id, tenantId, stageId: action.stageId },
    data: { stageId },
  });
  if (moved.count !== 1) {
    throw new ActionAgendaSyncError(
      "A ação mudou de etapa enquanto a agenda era atualizada. Atualize a tela.",
    );
  }
  await db.legalActionStageHistory.create({
    data: {
      actionId: action.id,
      fromStageId: action.stageId,
      toStageId: stageId,
      changedById: actorId,
    },
  });
  await recordAudit(
    {
      actorId,
      tenantId,
      action: "MOVE_STAGE",
      entityType: "LegalAction",
      entityId: action.id,
      changes: {
        fromStageId: action.stageId,
        toStageId: stageId,
        via: "agenda",
      },
    },
    db,
  );
}

/**
 * O evento ligado a uma ação é a fonte desta chamada: data, cliente e
 * processo voltam para a ação; concluir/cancelar/reabrir move a etapa.
 * Tarefa de caso só conclui pelo fluxo do caso — cancelar ou reabrir por
 * aqui é recusado, para o caso não ficar inconsistente.
 */
export async function applyAgendaEventToAction(
  db: DbClient,
  agendaEventId: number,
  tenantId: string,
  actorId: number | null,
): Promise<void> {
  const event = await db.agendaEvent.findFirst({
    where: { id: agendaEventId, tenantId },
    select: {
      id: true,
      status: true,
      title: true,
      start: true,
      priority: true,
      clientId: true,
      processId: true,
      responsibleId: true,
      legalActionId: true,
    },
  });
  if (!event?.legalActionId) return;

  const action = await db.legalAction.findFirst({
    where: { id: event.legalActionId, tenantId },
    select: actionSelect,
  });
  if (!action) return;

  if (event.clientId && event.clientId !== action.clientId) {
    const client = await db.client.findFirst({
      where: { id: event.clientId, tenantId },
      select: { id: true },
    });
    if (!client) throw new ActionAgendaSyncError("Cliente não encontrado.");
  }
  if (event.processId && event.processId !== action.processId) {
    const process = await db.process.findFirst({
      where: { id: event.processId, tenantId },
      select: { id: true },
    });
    if (!process) throw new ActionAgendaSyncError("Processo não encontrado.");
  }

  const sameDate = action.dueDate?.getTime() === event.start.getTime();
  const fieldsChanged =
    !sameDate ||
    action.title !== event.title ||
    action.priority !== event.priority ||
    action.responsibleId !== event.responsibleId ||
    (event.clientId != null && event.clientId !== action.clientId) ||
    event.processId !== action.processId;

  if (fieldsChanged) {
    await db.legalAction.update({
      where: { id: action.id },
      data: {
        title: event.title,
        dueDate: event.start,
        priority: event.priority,
        responsibleId: event.responsibleId,
        processId: event.processId,
        ...(event.clientId != null ? { clientId: event.clientId } : {}),
      },
    });
  }

  const targetKey =
    event.status === "CONCLUIDO"
      ? "CONCLUIDA"
      : event.status === "CANCELADO"
        ? "CANCELADA"
        : null;

  if (targetKey) {
    if (action.stage.key === targetKey) return;
    if (action.workflowInstanceId) {
      if (targetKey !== "CONCLUIDA") {
        throw new ActionAgendaSyncError(
          "Tarefa de caso não cancela pela agenda. Cancele pelo caso.",
        );
      }
      if (actorId == null) {
        throw new ActionAgendaSyncError(
          "Não foi possível identificar quem concluiu esta tarefa.",
        );
      }
      const { completeWorkflowTask } = await import(
        "@/lib/casos/complete-task"
      );
      await completeWorkflowTask(db, {
        tenantId,
        actionId: action.id,
        actorId,
      });
      return;
    }
    const stageId = await stageIdByKey(
      db,
      tenantId,
      action.stage.pipelineId,
      targetKey,
    );
    await moveActionToStage(db, action, stageId, tenantId, actorId);
    return;
  }

  if (!TERMINAL_STAGE_KEYS.includes(action.stage.key)) return;
  if (action.workflowInstanceId) {
    throw new ActionAgendaSyncError(
      "Tarefa de caso não reabre pela agenda. Reabra pelo caso.",
    );
  }

  const history = await db.legalActionStageHistory.findMany({
    where: { actionId: action.id },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { fromStage: { select: { id: true, key: true } } },
  });
  const previous = history.find(
    (row) => row.fromStage && !TERMINAL_STAGE_KEYS.includes(row.fromStage.key),
  );
  const stageId =
    previous?.fromStage?.id ??
    (await stageIdByKey(db, tenantId, action.stage.pipelineId, "NOVA"));
  await moveActionToStage(db, action, stageId, tenantId, actorId);
}
