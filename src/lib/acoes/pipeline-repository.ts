/**
 * CRUD dos pipelines (fluxos) do Kanban de Ações — só Admin humano (as
 * rotas usam requireAdmin). Pipeline nunca é apagado: "arquivar" =
 * `active: false`, e só sem ações em andamento. O Geral não é arquivável.
 *
 * Feature-025.1: TUDO é escopado por `tenantId` (cada escritório tem os seus
 * fluxos); linha com `tenantId` nulo é modelo e nunca é lida aqui.
 */

import type { LegalActionPipeline, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { TERMINAL_ACTION_STAGE_KEYS } from "./constants";
import {
  GENERAL_PIPELINE_KEY,
  PipelineError,
  normalizeArea,
} from "./pipelines";
import { normalizeStageName, stageKeyFromName } from "./stage-repository";
import type { LegalActionPipelineDTO } from "./types";
import type {
  LegalActionPipelineCreateInput,
  LegalActionPipelineUpdateInput,
} from "./validation";

const ORDER = [
  { sortOrder: "asc" as const },
  { id: "asc" as const },
] satisfies Prisma.LegalActionPipelineOrderByWithRelationInput[];

/** Etapas com que todo pipeline novo nasce (keys reservadas). */
const BASE_STAGES = [
  { key: "NOVA", name: "Entrada", color: "slate", isClosing: false },
  { key: "CONCLUIDA", name: "Encerrado", color: "green", isClosing: true },
  { key: "CANCELADA", name: "Cancelada", color: "gray", isClosing: false },
] as const;

export function toPipelineDTO(
  pipeline: LegalActionPipeline,
  openActionCount?: number,
): LegalActionPipelineDTO {
  return {
    id: pipeline.id,
    key: pipeline.key,
    name: pipeline.name,
    area: pipeline.area,
    kind: pipeline.kind,
    sortOrder: pipeline.sortOrder,
    active: pipeline.active,
    isDefaultForArea: pipeline.isDefaultForArea,
    ...(openActionCount === undefined ? {} : { openActionCount }),
  };
}

export async function listActivePipelines(
  tenantId: string,
  db: DbClient = prisma,
): Promise<LegalActionPipelineDTO[]> {
  let rows = await db.legalActionPipeline.findMany({
    where: { tenantId, active: true },
    orderBy: ORDER,
  });
  if (rows.length === 0) {
    // Escritório sem nenhum fluxo (criado antes da semeadura ou por outro
    // caminho): semeia GERAL + etapas + fluxos de área (idempotente) e relê.
    // Escritório que só arquivou os fluxos NÃO é semeado de novo (já tem linhas).
    const { ensureTenantPipelines } = await import("./pipeline-seed");
    try {
      await ensureTenantPipelines(db, tenantId);
    } catch (error) {
      // Duas requisições semearam ao mesmo tempo: a outra venceu — só relê.
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
    rows = await db.legalActionPipeline.findMany({
      where: { tenantId, active: true },
      orderBy: ORDER,
    });
  }
  return rows.map((row) => toPipelineDTO(row));
}

/** Todos (inclusive arquivados) com a contagem de ações em andamento. */
export async function listPipelinesForAdmin(
  tenantId: string,
  db: DbClient = prisma,
): Promise<LegalActionPipelineDTO[]> {
  const rows = await db.legalActionPipeline.findMany({
    where: { tenantId },
    orderBy: ORDER,
  });
  const counts = await db.legalAction.groupBy({
    by: ["stageId"],
    where: {
      tenantId,
      stage: { key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] } },
    },
    _count: { _all: true },
  });
  const stages = await db.legalActionStage.findMany({
    where: { tenantId, id: { in: counts.map((row) => row.stageId) } },
    select: { id: true, pipelineId: true },
  });
  const pipelineOf = new Map(
    stages.map((stage) => [stage.id, stage.pipelineId]),
  );
  const open = new Map<number, number>();
  for (const row of counts) {
    const pipelineId = pipelineOf.get(row.stageId);
    if (pipelineId)
      open.set(pipelineId, (open.get(pipelineId) ?? 0) + row._count._all);
  }
  return rows.map((row) => toPipelineDTO(row, open.get(row.id) ?? 0));
}

async function assertUniquePipelineName(
  db: Prisma.TransactionClient,
  tenantId: string,
  name: string,
  exceptId?: number,
) {
  const wanted = normalizeStageName(name);
  const rows = await db.legalActionPipeline.findMany({
    where: {
      tenantId,
      active: true,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { name: true },
  });
  if (rows.some((row) => normalizeStageName(row.name) === wanted)) {
    throw new PipelineError(`Já existe um pipeline chamado "${name}".`, 409);
  }
}

/** Marca como padrão da área desmarcando o padrão anterior (índice único
 * parcial: no máximo um padrão ativo por área). */
async function clearDefault(
  db: Prisma.TransactionClient,
  tenantId: string,
  area: string,
  exceptId?: number,
) {
  await db.legalActionPipeline.updateMany({
    where: {
      tenantId,
      area,
      isDefaultForArea: true,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    data: { isDefaultForArea: false },
  });
}

export async function createLegalActionPipeline(
  input: LegalActionPipelineCreateInput,
  tenantId: string,
  actorId: number,
  db: DbClient = prisma,
): Promise<LegalActionPipelineDTO> {
  return runInTransaction(db, async (tx) => {
    await assertUniquePipelineName(tx, tenantId, input.name);
    const area = normalizeArea(input.area);
    if (input.isDefaultForArea && !area) {
      throw new PipelineError("Pipeline padrão precisa de uma área.");
    }
    const base = stageKeyFromName(input.name);
    const taken = new Set(
      (
        await tx.legalActionPipeline.findMany({
          where: { tenantId, key: { startsWith: base } },
          select: { key: true },
        })
      ).map((row) => row.key),
    );
    let key = base;
    for (let n = 2; taken.has(key); n += 1) key = `${base}_${n}`;
    const last = await tx.legalActionPipeline.findFirst({
      where: { tenantId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    if (input.isDefaultForArea && area) await clearDefault(tx, tenantId, area);
    const pipeline = await tx.legalActionPipeline.create({
      data: {
        tenantId,
        key,
        name: input.name,
        area,
        kind: input.kind,
        isDefaultForArea: input.isDefaultForArea && !!area,
        sortOrder: (last?.sortOrder ?? 0) + 10,
      },
    });
    await tx.legalActionStage.createMany({
      data: BASE_STAGES.map((stage, index) => ({
        ...stage,
        tenantId,
        pipelineId: pipeline.id,
        sortOrder: (index + 1) * 10,
      })),
    });
    await recordAudit(
      {
        actorId,
        action: "CREATE",
        entityType: "LegalActionPipeline",
        entityId: pipeline.id,
        changes: { name: input.name, area, kind: input.kind },
      },
      tx,
    );
    return toPipelineDTO(pipeline);
  });
}

export async function updateLegalActionPipeline(
  id: number,
  input: LegalActionPipelineUpdateInput,
  tenantId: string,
  actorId: number,
  db: DbClient = prisma,
): Promise<LegalActionPipelineDTO> {
  return runInTransaction(db, async (tx) => {
    const existing = await tx.legalActionPipeline.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new PipelineError("Pipeline não encontrado", 404);
    const isGeneral = existing.key === GENERAL_PIPELINE_KEY;
    if (isGeneral && (input.active === false || input.area)) {
      throw new PipelineError(
        "O pipeline Geral não pode ser arquivado nem ganhar área.",
        409,
      );
    }
    if (input.name !== undefined)
      await assertUniquePipelineName(tx, tenantId, input.name, id);
    if (input.active === false && existing.active) {
      const open = await tx.legalAction.count({
        where: {
          tenantId,
          stage: {
            pipelineId: id,
            key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] },
          },
        },
      });
      if (open > 0) {
        throw new PipelineError(
          `O pipeline tem ${open} ${open === 1 ? "ação em andamento" : "ações em andamento"}. Mude-as de pipeline antes de arquivar.`,
          409,
          { openActionCount: open },
        );
      }
    }
    const area =
      input.area === undefined ? existing.area : normalizeArea(input.area);
    const wantsDefault =
      input.isDefaultForArea ??
      (input.area === undefined ? existing.isDefaultForArea : false);
    if (wantsDefault && !area) {
      throw new PipelineError("Pipeline padrão precisa de uma área.");
    }
    const active = input.active ?? existing.active;
    if (wantsDefault && area && active)
      await clearDefault(tx, tenantId, area, id);
    const pipeline = await tx.legalActionPipeline.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.kind !== undefined ? { kind: input.kind } : {}),
        area,
        isDefaultForArea: wantsDefault && active,
        active,
      },
    });
    await recordAudit(
      {
        actorId,
        action: "UPDATE",
        entityType: "LegalActionPipeline",
        entityId: id,
        changes: input,
      },
      tx,
    );
    return toPipelineDTO(pipeline);
  });
}

/** Nova ordem: exige a lista COMPLETA dos ativos (409 se mudou). */
export async function reorderLegalActionPipelines(
  pipelineIds: number[],
  tenantId: string,
  actorId: number,
  db: DbClient = prisma,
): Promise<LegalActionPipelineDTO[]> {
  return runInTransaction(db, async (tx) => {
    const active = await tx.legalActionPipeline.findMany({
      where: { tenantId, active: true },
      select: { id: true },
    });
    const current = new Set(active.map((row) => row.id));
    if (
      current.size !== pipelineIds.length ||
      pipelineIds.some((id) => !current.has(id))
    ) {
      throw new PipelineError(
        "Os pipelines mudaram enquanto você reorganizava. Recarregue e tente de novo.",
        409,
      );
    }
    for (const [index, id] of pipelineIds.entries()) {
      // Já validado acima: `id` está entre os pipelines ATIVOS DESTE escritório.
      await tx.legalActionPipeline.updateMany({
        where: { id, tenantId },
        data: { sortOrder: (index + 1) * 10 },
      });
    }
    await recordAudit(
      {
        actorId,
        action: "REORDER",
        entityType: "LegalActionPipeline",
        entityId: "ordem",
        changes: { pipelineIds },
      },
      tx,
    );
    return listActivePipelines(tenantId, tx);
  });
}
