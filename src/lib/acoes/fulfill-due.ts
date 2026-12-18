/**
 * "Prazo cumprido" no card de Ações: o prazo era DESTA etapa. Cumprir não
 * encerra a ação: ela avança para a próxima etapa do fluxo, o prazo sai do
 * card e o compromisso da Agenda fica como CONCLUÍDO (não "cancelado"), para
 * o histórico mostrar que foi cumprido. Tudo numa transação: ou as três
 * coisas acontecem, ou nenhuma.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { cancelReminders } from "@/lib/agenda/reminder-repository";
import { LegalActionError, moveLegalAction } from "./repository";
import type { LegalActionDTO } from "./types";
import { nextStageForFulfillment } from "./next-stage";

export { nextStageForFulfillment } from "./next-stage";

export interface FulfillDueResult {
  action: LegalActionDTO;
  /** Para o "Desfazer": de onde a ação saiu e qual era o prazo. */
  previousStageId: number;
  previousDueDate: string;
}

export async function fulfillLegalActionDue(
  id: number,
  tenantId: string,
  actorId: number,
  /** Etapa em que a pessoa VIU a ação; divergiu = 409 (outra pessoa moveu). */
  expectedFromStageId: number,
  db: DbClient = prisma,
): Promise<FulfillDueResult> {
  return runInTransaction(db, async (tx) => {
    const existing = await tx.legalAction.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        dueDate: true,
        stageId: true,
        stage: { select: { pipelineId: true } },
      },
    });
    if (!existing) throw new LegalActionError("Ação não encontrada", 404);
    if (existing.stageId !== expectedFromStageId) {
      throw new LegalActionError(
        "Esta ação foi movida por outra pessoa enquanto o quadro estava aberto. O quadro foi atualizado.",
        409,
      );
    }
    if (!existing.dueDate) {
      throw new LegalActionError("Esta ação não tem prazo para cumprir.", 409);
    }

    const stages = await tx.legalActionStage.findMany({
      where: { tenantId, pipelineId: existing.stage.pipelineId },
      select: { id: true, key: true, sortOrder: true, active: true },
    });
    const next = nextStageForFulfillment(stages, existing.stageId);
    if (!next) {
      throw new LegalActionError(
        "Esta ação já está encerrada: não há etapa seguinte.",
      );
    }

    // 1) O compromisso da Agenda fica CONCLUÍDO antes de o prazo sair da
    //    ação: sem isso o espelho o marcaria como cancelado.
    const events = await tx.agendaEvent.findMany({
      where: {
        legalActionId: id,
        tenantId,
        status: { notIn: ["CONCLUIDO", "CANCELADO"] },
      },
      select: { id: true },
    });
    for (const event of events) {
      await tx.agendaEvent.update({
        where: { id: event.id },
        data: { status: "CONCLUIDO" },
      });
      await cancelReminders("agendaEvent", event.id, tx);
    }

    // 2) O prazo sai do card.
    await tx.legalAction.update({
      where: { id },
      data: { dueDate: null },
    });

    // 3) Avança pelo mesmo caminho de "Mover para": escopo do caso,
    //    histórico de etapas, auditoria e conflito entre duas pessoas.
    const action = await moveLegalAction(
      id,
      next.id,
      tenantId,
      actorId,
      tx,
      existing.stageId,
    );

    await recordAudit(
      {
        actorId,
        tenantId,
        action: "DUE_FULFILLED",
        entityType: "LegalAction",
        entityId: id,
        changes: {
          dueDate: existing.dueDate.toISOString(),
          fromStageId: existing.stageId,
          toStageId: next.id,
        },
      },
      tx,
    );

    return {
      action,
      previousStageId: existing.stageId,
      previousDueDate: existing.dueDate.toISOString(),
    };
  });
}
