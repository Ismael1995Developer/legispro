/**
 * Motor de regras das publicações (Fase C): "categoria → etapa" POR
 * PIPELINE (`PipelineRule`), com modo:
 *
 * - OBSERVAR: só registra o que a regra faria (`PublicationSuggestion`
 *   OBSERVADA) — para validar regras com o trabalho real antes de ligar.
 * - SUGERIR: sugestão PENDENTE; alguém aceita ou recusa.
 * - AUTOMATICO: move o card NA HORA (status APLICADA, auditoria
 *   AUTO_MOVE_STAGE, "Desfazer" disponível) — somente se TODAS as guardas
 *   passarem; senão vira sugestão com o motivo (`reason`).
 *
 * Guardas da automática (qualquer uma barra → sugestão):
 * interruptor geral desligado; tarefa de caso (workflow); destino terminal ou
 * de encerramento; destino não está à frente da etapa atual (evita
 * retrocesso); publicação não é mais nova que a última mudança de etapa
 * (publicação antiga não rebaixa).
 *
 * Feature-025.4: TUDO é escopado por `tenantId` (regras, interruptores e
 * sugestões de cada escritório).
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { getSetting, setSetting } from "@/lib/integracoes/settings";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { LegalActionError, moveLegalAction } from "@/lib/acoes/repository";
import { isPublicationCategory, type PublicationCategory } from "./classify";

export const AUTOMATION_SETTING = "sij_automacao_ativa";
export const SYNC_PAUSED_SETTING = "sij_sync_pausado";

export const RULE_MODES = ["OBSERVAR", "SUGERIR", "AUTOMATICO"] as const;
export type RuleMode = (typeof RULE_MODES)[number];

const TERMINAL = TERMINAL_ACTION_STAGE_KEYS as readonly string[];

/** Problema de UMA regra, para a tela marcar a linha certa. */
export interface RuleIssue {
  category: string;
  message: string;
}

export class RulesError extends Error {
  /** Vai no corpo da resposta (`handleApiError`): `{ error, issues }`. */
  public payload?: { issues: RuleIssue[] };

  constructor(
    message: string,
    public status = 400,
    issues?: RuleIssue[],
  ) {
    super(message);
    if (issues?.length) this.payload = { issues };
  }
}

/* ------------------------------ interruptores ------------------------------ */

export interface AutomationSwitches {
  /** Liga as regras AUTOMATICO (desligado: elas só sugerem). */
  automationEnabled: boolean;
  /** Pausa a sincronização com o SIJ (cron e botão). */
  syncPaused: boolean;
}

export async function getAutomationSwitches(
  tenantId: string,
): Promise<AutomationSwitches> {
  const [automation, paused] = await Promise.all([
    getSetting(AUTOMATION_SETTING, tenantId),
    getSetting(SYNC_PAUSED_SETTING, tenantId),
  ]);
  return {
    automationEnabled: automation === "true",
    syncPaused: paused === "true",
  };
}

export async function setAutomationSwitches(
  patch: Partial<AutomationSwitches>,
  tenantId: string,
  actorId: number,
): Promise<AutomationSwitches> {
  if (patch.automationEnabled !== undefined) {
    await setSetting(
      AUTOMATION_SETTING,
      String(patch.automationEnabled),
      tenantId,
    );
  }
  if (patch.syncPaused !== undefined) {
    await setSetting(SYNC_PAUSED_SETTING, String(patch.syncPaused), tenantId);
  }
  await recordAudit({
    actorId,
    tenantId,
    action: "SIJ_AUTOMATION_SWITCHES",
    entityType: "Setting",
    entityId: "sij",
    changes: patch as Prisma.InputJsonValue,
  });
  return getAutomationSwitches(tenantId);
}

/* --------------------------------- regras --------------------------------- */

export interface PipelineRuleDTO {
  category: PublicationCategory;
  targetStageId: number;
  mode: RuleMode;
}

export interface PipelineRuleInput {
  category: PublicationCategory;
  /** Nulo = sem regra para a categoria. */
  targetStageId: number | null;
  mode: RuleMode;
}

export async function listPipelineRules(
  pipelineId: number,
  tenantId: string,
  db: DbClient = prisma,
): Promise<PipelineRuleDTO[]> {
  const rows = await db.pipelineRule.findMany({
    where: { pipelineId, active: true, pipeline: { tenantId } },
    select: { category: true, targetStageId: true, mode: true },
    orderBy: { category: "asc" },
  });
  return rows.filter((row) =>
    isPublicationCategory(row.category),
  ) as PipelineRuleDTO[];
}

/**
 * Substitui as regras do pipeline pelas enviadas. Etapa precisa ser ativa e
 * do MESMO pipeline; AUTOMATICO nunca para etapa terminal/de encerramento
 * (encerrar exige confirmação humana).
 */
/**
 * Confere as regras contra o fluxo DO escritório: etapa ativa do MESMO fluxo e
 * nada de AUTOMATICO para encerramento. Usada por salvar e por simular; recusa
 * com TODOS os problemas, por categoria. Devolve só as regras com etapa.
 */
async function validatePipelineRules(
  pipelineId: number,
  rules: PipelineRuleInput[],
  tenantId: string,
  db: DbClient,
) {
  const pipeline = await db.legalActionPipeline.findFirst({
    where: { id: pipelineId, tenantId },
    select: { active: true },
  });
  if (!pipeline?.active) throw new RulesError("Pipeline não encontrado", 404);
  const kept = rules.filter((rule) => rule.targetStageId !== null);
  const stages = await db.legalActionStage.findMany({
    where: {
      id: { in: kept.map((rule) => rule.targetStageId!) },
      tenantId,
      pipelineId,
      active: true,
    },
    select: {
      id: true,
      key: true,
      name: true,
      isClosing: true,
      sortOrder: true,
      active: true,
    },
  });
  const byId = new Map(stages.map((stage) => [stage.id, stage]));
  // Confere TODAS as regras antes de recusar: a tela marca cada linha com o
  // próprio problema (antes parava na primeira, sem dizer qual).
  const issues: RuleIssue[] = [];
  for (const rule of kept) {
    const stage = byId.get(rule.targetStageId!);
    if (!stage) {
      issues.push({
        category: rule.category,
        message:
          "Etapa de destino inválida: precisa ser uma etapa ativa deste fluxo.",
      });
      continue;
    }
    if (
      rule.mode === "AUTOMATICO" &&
      (TERMINAL.includes(stage.key) || stage.isClosing)
    ) {
      issues.push({
        category: rule.category,
        message: `"${stage.name}" é etapa de encerramento: a regra pode sugerir, mas não movimentar automaticamente.`,
      });
    }
  }
  if (issues.length > 0) {
    throw new RulesError(
      issues.length === 1
        ? issues[0].message
        : `${issues.length} regras precisam de ajuste antes de salvar.`,
      400,
      issues,
    );
  }
  return { kept, byId };
}

export async function savePipelineRules(
  pipelineId: number,
  rules: PipelineRuleInput[],
  tenantId: string,
  actorId: number,
  db: DbClient = prisma,
): Promise<PipelineRuleDTO[]> {
  const { kept } = await validatePipelineRules(pipelineId, rules, tenantId, db);
  await runInTransaction(db, async (tx) => {
    await tx.pipelineRule.deleteMany({
      where: {
        pipelineId,
        category: { notIn: kept.map((rule) => rule.category) },
      },
    });
    for (const rule of kept) {
      await tx.pipelineRule.upsert({
        where: { pipelineId_category: { pipelineId, category: rule.category } },
        update: {
          targetStageId: rule.targetStageId!,
          mode: rule.mode,
          active: true,
        },
        create: {
          pipelineId,
          category: rule.category,
          targetStageId: rule.targetStageId!,
          mode: rule.mode,
          createdById: actorId,
        },
      });
    }
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "SAVE_PIPELINE_RULES",
        entityType: "LegalActionPipeline",
        entityId: pipelineId,
        changes: { rules: kept } as unknown as Prisma.InputJsonValue,
      },
      tx,
    );
  });
  return listPipelineRules(pipelineId, tenantId, db);
}

/* ------------------------------ aplicação --------------------------------- */

export interface RuleOutcome {
  suggested: number;
  applied: number;
  observed: number;
}

export interface PublicationForRules {
  id: number;
  tenantId: string;
  processId: number | null;
  category: string;
  availableAt: Date;
}

/**
 * Aplica as regras de UMA publicação vinculada às ações (não terminais) do
 * processo. Idempotente: (publicação, ação) é único — repetir não duplica
 * nem move de novo. Ação que já tem sugestão PENDENTE para a mesma etapa
 * (de outra publicação) não ganha outra.
 */
export async function applyRulesForPublication(
  publication: PublicationForRules,
  db: DbClient = prisma,
): Promise<RuleOutcome> {
  const outcome: RuleOutcome = { suggested: 0, applied: 0, observed: 0 };
  if (!publication.processId) return outcome;
  if (!isPublicationCategory(publication.category)) return outcome;

  const actions = await db.legalAction.findMany({
    where: {
      tenantId: publication.tenantId,
      processId: publication.processId,
      stage: { key: { notIn: [...TERMINAL] } },
    },
    select: {
      id: true,
      stageId: true,
      workflowInstanceId: true,
      stage: { select: { pipelineId: true, sortOrder: true } },
    },
  });
  if (!actions.length) return outcome;

  const rules = await db.pipelineRule.findMany({
    where: {
      category: publication.category,
      active: true,
      pipeline: { tenantId: publication.tenantId },
      pipelineId: { in: [...new Set(actions.map((a) => a.stage.pipelineId))] },
    },
    select: {
      id: true,
      pipelineId: true,
      mode: true,
      targetStage: {
        select: {
          id: true,
          key: true,
          active: true,
          isClosing: true,
          sortOrder: true,
        },
      },
    },
  });
  const ruleOf = new Map(rules.map((rule) => [rule.pipelineId, rule]));
  let automationEnabled: boolean | null = null;

  for (const action of actions) {
    const rule = ruleOf.get(action.stage.pipelineId);
    const target = rule?.targetStage;
    if (!rule || !target?.active || target.id === action.stageId) continue;
    const base = {
      tenantId: publication.tenantId,
      publicationId: publication.id,
      actionId: action.id,
      fromStageId: action.stageId,
      toStageId: target.id,
      ruleKey: publication.category,
      ruleId: rule.id,
      mode: rule.mode,
    };

    if (rule.mode === "OBSERVAR") {
      const created = await db.publicationSuggestion.createMany({
        data: [{ ...base, status: "OBSERVADA" }],
        skipDuplicates: true,
      });
      outcome.observed += created.count;
      continue;
    }

    let reason: string | null = null;
    if (rule.mode === "AUTOMATICO") {
      automationEnabled ??= (await getAutomationSwitches(publication.tenantId))
        .automationEnabled;
      reason = await automaticGuard({
        automationEnabled,
        action,
        target,
        availableAt: publication.availableAt,
        tenantId: publication.tenantId,
        db,
      });
      if (!reason) {
        const moved = await moveAutomatically(base, db);
        if (moved === "APPLIED") {
          outcome.applied += 1;
          continue;
        }
        if (moved === "DUPLICATE") continue;
        reason = "A ação mudou de etapa durante a automação.";
      }
    }

    const pending = await db.publicationSuggestion.count({
      where: {
        tenantId: publication.tenantId,
        actionId: action.id,
        toStageId: target.id,
        status: "PENDENTE",
      },
    });
    if (pending > 0) continue;
    const created = await db.publicationSuggestion.createMany({
      data: [{ ...base, status: "PENDENTE", reason }],
      skipDuplicates: true,
    });
    outcome.suggested += created.count;
  }
  return outcome;
}

/* ------------------------------ simulação --------------------------------- */

export const SIMULATION_DAYS = 30;
const SIMULATION_MAX_PUBLICATIONS = 50;
const SIMULATION_MAX_ITEMS = 100;

export type SimulationOutcome =
  "OBSERVARIA" | "SUGERIRIA" | "MOVERIA" | "SUGERIRIA_BLOQUEADA" | "SEM_EFEITO";

export interface SimulationItem {
  publicationId: number;
  availableAt: Date;
  category: string;
  processId: number;
  actionId: number;
  fromStage: string;
  toStage: string;
  outcome: SimulationOutcome;
  /** Por que não moveria (guarda) ou por que não teria efeito. */
  reason: string | null;
}

export interface SimulationResult {
  days: number;
  publications: number;
  automationEnabled: boolean;
  summary: Record<SimulationOutcome, number>;
  items: SimulationItem[];
  /** Mais itens do que os devolvidos (a lista é cortada). */
  truncated: boolean;
}

/**
 * O que as regras ENVIADAS (podem estar só no rascunho) fariam com as
 * publicações vinculadas dos últimos `SIMULATION_DAYS` dias, nas ações do
 * fluxo. SOMENTE LEITURA: não cria sugestão, não move, não audita. Mesmas
 * decisões de `applyRulesForPublication` (mesma `automaticGuard`); só vale
 * para publicações do monitoramento contratado — a consulta pública por OAB
 * não é gravada e não passa pelas regras. Não devolve texto de publicação.
 */
export async function simulatePipelineRules(
  pipelineId: number,
  rules: PipelineRuleInput[],
  tenantId: string,
  db: DbClient = prisma,
  now = new Date(),
): Promise<SimulationResult> {
  const { kept, byId } = await validatePipelineRules(
    pipelineId,
    rules,
    tenantId,
    db,
  );
  const summary: Record<SimulationOutcome, number> = {
    OBSERVARIA: 0,
    SUGERIRIA: 0,
    MOVERIA: 0,
    SUGERIRIA_BLOQUEADA: 0,
    SEM_EFEITO: 0,
  };
  const { automationEnabled } = await getAutomationSwitches(tenantId);
  const empty = {
    days: SIMULATION_DAYS,
    publications: 0,
    automationEnabled,
    summary,
    items: [],
    truncated: false,
  };
  if (!kept.length) return empty;
  const ruleOf = new Map(kept.map((rule) => [rule.category, rule]));

  const since = new Date(now.getTime() - SIMULATION_DAYS * 86_400_000);
  const publications = await db.courtPublication.findMany({
    where: {
      tenantId,
      processId: { not: null },
      availableAt: { gte: since },
      category: { in: [...ruleOf.keys()] },
    },
    orderBy: { availableAt: "desc" },
    take: SIMULATION_MAX_PUBLICATIONS,
    select: { id: true, processId: true, category: true, availableAt: true },
  });
  if (!publications.length) return empty;

  const actions = await db.legalAction.findMany({
    where: {
      tenantId,
      processId: { in: [...new Set(publications.map((p) => p.processId!))] },
      stage: { pipelineId, key: { notIn: [...TERMINAL] } },
    },
    select: {
      id: true,
      processId: true,
      stageId: true,
      workflowInstanceId: true,
      stage: { select: { name: true, sortOrder: true } },
    },
  });
  const actionIds = actions.map((action) => action.id);
  const existing = actionIds.length
    ? await db.publicationSuggestion.findMany({
        where: {
          tenantId,
          actionId: { in: actionIds },
          OR: [
            { publicationId: { in: publications.map((p) => p.id) } },
            { status: "PENDENTE" },
          ],
        },
        select: {
          publicationId: true,
          actionId: true,
          toStageId: true,
          status: true,
        },
      })
    : [];
  const handled = new Set(
    existing.map((row) => `${row.publicationId}:${row.actionId}`),
  );
  const pendingTo = new Set(
    existing
      .filter((row) => row.status === "PENDENTE")
      .map((row) => `${row.actionId}:${row.toStageId}`),
  );

  const items: SimulationItem[] = [];
  let total = 0;
  for (const publication of publications) {
    const rule = ruleOf.get(publication.category as PublicationCategory)!;
    const target = byId.get(rule.targetStageId!)!;
    for (const action of actions) {
      if (action.processId !== publication.processId) continue;
      let outcome: SimulationOutcome;
      let reason: string | null = null;
      if (target.id === action.stageId) {
        outcome = "SEM_EFEITO";
        reason = "A ação já está nesta etapa.";
      } else if (handled.has(`${publication.id}:${action.id}`)) {
        outcome = "SEM_EFEITO";
        reason = "Esta publicação já foi tratada para esta ação.";
      } else if (rule.mode === "OBSERVAR") {
        outcome = "OBSERVARIA";
      } else {
        if (rule.mode === "AUTOMATICO") {
          reason = await automaticGuard({
            automationEnabled,
            action,
            target,
            availableAt: publication.availableAt,
            tenantId,
            db,
          });
        }
        if (rule.mode === "AUTOMATICO" && !reason) {
          outcome = "MOVERIA";
        } else if (pendingTo.has(`${action.id}:${target.id}`)) {
          outcome = "SEM_EFEITO";
          reason = "Já existe sugestão pendente para esta etapa.";
        } else {
          outcome = reason ? "SUGERIRIA_BLOQUEADA" : "SUGERIRIA";
        }
      }
      summary[outcome] += 1;
      total += 1;
      if (items.length < SIMULATION_MAX_ITEMS) {
        items.push({
          publicationId: publication.id,
          availableAt: publication.availableAt,
          category: publication.category,
          processId: publication.processId!,
          actionId: action.id,
          fromStage: action.stage.name,
          toStage: target.name,
          outcome,
          reason,
        });
      }
    }
  }
  return {
    days: SIMULATION_DAYS,
    publications: publications.length,
    automationEnabled,
    summary,
    items,
    truncated: total > items.length,
  };
}

async function automaticGuard(args: {
  automationEnabled: boolean;
  action: {
    id: number;
    workflowInstanceId: number | null;
    stage: { sortOrder: number };
  };
  target: { key: string; isClosing: boolean; sortOrder: number };
  availableAt: Date;
  tenantId: string;
  db: DbClient;
}): Promise<string | null> {
  if (!args.automationEnabled) {
    return "Automação desligada (Configurações → Monitoramento jurídico): ficou como sugestão.";
  }
  if (args.action.workflowInstanceId !== null) {
    return "Tarefa de caso (workflow): só o caso move.";
  }
  if (TERMINAL.includes(args.target.key) || args.target.isClosing) {
    return "Etapa de encerramento exige confirmação.";
  }
  if (args.target.sortOrder <= args.action.stage.sortOrder) {
    return "O destino não está à frente da etapa atual (evita retrocesso).";
  }
  const last = await args.db.legalActionStageHistory.findFirst({
    where: { actionId: args.action.id, action: { tenantId: args.tenantId } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (last && args.availableAt <= last.createdAt) {
    return "Publicação anterior à última mudança de etapa da ação.";
  }
  return null;
}

/** Move pela regra (mesmo caminho do Kanban, com `fromStageId`) e registra a
 * sugestão APLICADA — tudo ou nada. */
async function moveAutomatically(
  base: {
    tenantId: string;
    publicationId: number;
    actionId: number;
    fromStageId: number;
    toStageId: number;
    ruleKey: string;
    ruleId: number;
    mode: string;
  },
  db: DbClient,
): Promise<"APPLIED" | "CONFLICT" | "DUPLICATE"> {
  try {
    await runInTransaction(db, async (tx) => {
      // Antes de mover: a mesma publicação já tratou esta ação? Nada a fazer.
      const existing = await tx.publicationSuggestion.count({
        where: {
          tenantId: base.tenantId,
          publicationId: base.publicationId,
          actionId: base.actionId,
        },
      });
      if (existing > 0) throw new DuplicateSuggestion();
      await moveLegalAction(
        base.actionId,
        base.toStageId,
        base.tenantId,
        null,
        tx,
        base.fromStageId,
      );
      const suggestion = await tx.publicationSuggestion.create({
        data: { ...base, status: "APLICADA", appliedAt: new Date() },
        select: { id: true },
      });
      await recordAudit(
        {
          actorId: null,
          tenantId: base.tenantId,
          action: "AUTO_MOVE_STAGE",
          entityType: "LegalAction",
          entityId: base.actionId,
          changes: {
            suggestionId: suggestion.id,
            ruleId: base.ruleId,
            publicationId: base.publicationId,
            fromStageId: base.fromStageId,
            toStageId: base.toStageId,
          },
        },
        tx,
      );
    });
    return "APPLIED";
  } catch (error) {
    if (error instanceof DuplicateSuggestion) return "DUPLICATE";
    if (error instanceof LegalActionError && error.status === 409)
      return "CONFLICT";
    throw error;
  }
}

class DuplicateSuggestion extends Error {}
