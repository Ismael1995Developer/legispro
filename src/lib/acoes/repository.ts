import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import { recordAudit } from "@/lib/audit";
import { parseBrazilDate } from "@/lib/acordos/status";
import type {
  LegalActionCreateInput,
  LegalActionFilters,
  LegalActionStageCreateInput,
  LegalActionStageUpdateInput,
  LegalActionUpdateInput,
} from "./validation";
import type {
  LegalActionDTO,
  LegalActionListResult,
  LegalActionStageDTO,
} from "./types";
import { TERMINAL_ACTION_STAGE_KEYS } from "./constants";

const PAGE_SIZE = 20;
const KANBAN_LIMIT = 500;
const TERMINAL_STAGE_KEYS: string[] = [...TERMINAL_ACTION_STAGE_KEYS];

export class LegalActionError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/**
 * Fase 1.2G (Achado 3) — `documents` é filtrado por `client: { tenantId }`
 * mesmo na LEITURA: GeneratedDocument é tenant-herdado (não tem coluna
 * própria, ver document-repository.ts), então uma relação cross-tenant já
 * gravada no banco (dado legado/inconsistente) não pode aparecer só porque a
 * escrita agora valida — a proteção não pode depender só do write novo.
 */
function buildActionInclude(tenantId: string) {
  return {
    client: { select: { name: true, company: true } },
    process: { select: { processNumber: true } },
    responsible: { select: { name: true } },
    stage: true,
    checklist: { orderBy: { position: "asc" as const } },
    documents: {
      where: { client: { tenantId } },
      select: { id: true, title: true },
    },
  } satisfies Prisma.LegalActionInclude;
}

type ActionWithRelations = Prisma.LegalActionGetPayload<{
  include: ReturnType<typeof buildActionInclude>;
}>;

function stageDTO(stage: ActionWithRelations["stage"]): LegalActionStageDTO {
  return {
    id: stage.id,
    key: stage.key,
    name: stage.name,
    color: stage.color,
    sortOrder: stage.sortOrder,
    active: stage.active,
  };
}

function toDTO(action: ActionWithRelations): LegalActionDTO {
  return {
    id: action.id,
    title: action.title,
    actionType: action.actionType,
    clientId: action.clientId,
    clientName: action.client.name,
    company: action.client.company,
    contractSignedAt: action.contractSignedAt?.toISOString() ?? null,
    processId: action.processId,
    processNumber: action.process?.processNumber ?? null,
    responsibleId: action.responsibleId,
    responsibleName: action.responsible?.name ?? null,
    priority: action.priority as LegalActionDTO["priority"],
    dueDate: action.dueDate?.toISOString() ?? null,
    description: action.description,
    notes: action.notes,
    stage: stageDTO(action.stage),
    checklist: action.checklist.map((item) => ({
      id: item.id,
      title: item.title,
      completed: item.completed,
      position: item.position,
    })),
    documents: action.documents,
    isLate:
      !!action.dueDate &&
      action.dueDate.getTime() < Date.now() &&
      !TERMINAL_STAGE_KEYS.includes(action.stage.key),
    createdAt: action.createdAt.toISOString(),
    updatedAt: action.updatedAt.toISOString(),
  };
}

function buildWhere(
  tenantId: string,
  filters: LegalActionFilters,
): Prisma.LegalActionWhereInput {
  const where: Prisma.LegalActionWhereInput = { tenantId };
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.responsibleId) where.responsibleId = filters.responsibleId;
  if (filters.stageId) where.stageId = filters.stageId;
  if (filters.actionType)
    where.actionType = { contains: filters.actionType, mode: "insensitive" };
  if (filters.priority) where.priority = filters.priority;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.dueFrom || filters.dueTo) {
    where.dueDate = saoPauloDateRange(filters.dueFrom, filters.dueTo);
  }
  if (filters.overdue) {
    where.dueDate = { lt: new Date() };
    where.stage = { key: { notIn: TERMINAL_STAGE_KEYS } };
  }
  if (filters.q) {
    const processNumber = filters.q.replace(/\D/g, "");
    where.OR = [
      { title: { contains: filters.q, mode: "insensitive" } },
      { actionType: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
      { client: { company: { contains: filters.q, mode: "insensitive" } } },
      ...(processNumber
        ? [{ process: { processNumber: { contains: processNumber } } }]
        : []),
    ];
  }
  return where;
}

export async function listLegalActions(
  tenantId: string,
  filters: LegalActionFilters,
  scopeWhere?: Prisma.LegalActionWhereInput,
): Promise<LegalActionListResult> {
  const where = { ...buildWhere(tenantId, filters), ...scopeWhere };
  const pageSize = filters.view === "kanban" ? KANBAN_LIMIT : PAGE_SIZE;
  const [total, actions, stages] = await Promise.all([
    prisma.legalAction.count({ where }),
    prisma.legalAction.findMany({
      where,
      include: buildActionInclude(tenantId),
      orderBy: [{ stage: { sortOrder: "asc" } }, { dueDate: "asc" }],
      skip: filters.view === "list" ? (filters.page - 1) * pageSize : 0,
      take: pageSize,
    }),
    prisma.legalActionStage.findMany({
      where: { tenantId, active: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);
  return {
    actions: actions.map(toDTO),
    stages: stages.map(stageDTO),
    total,
    page: filters.page,
    pageSize,
  };
}

async function assertRelations(
  tenantId: string,
  clientId: number,
  processId?: number | null,
  stageId?: number | null,
  responsibleId?: number | null,
  documentIds?: number[],
) {
  const client = await prisma.client.findFirst({
    where: { id: clientId, tenantId },
    select: { id: true },
  });
  if (!client) throw new LegalActionError("Cliente não encontrado", 404);
  if (processId) {
    const process = await prisma.process.findFirst({
      where: { id: processId, clientId, tenantId },
      select: { id: true },
    });
    if (!process)
      throw new LegalActionError(
        "O processo selecionado não pertence ao cliente informado",
      );
  }
  if (stageId) {
    const stage = await prisma.legalActionStage.findFirst({
      where: { id: stageId, tenantId, active: true },
      select: { id: true },
    });
    if (!stage) throw new LegalActionError("Etapa inválida", 400);
  }
  // Fase 1.2G (Achado 2) — responsável precisa ter membership ATIVA no
  // tenant corrente; não basta existir como User (nunca confiar em
  // clientId/processId/UI para inferir isolamento de um relacionamento
  // independente).
  if (responsibleId) {
    const membership = await prisma.tenantMembership.findFirst({
      where: { userId: responsibleId, tenantId, active: true },
      select: { id: true },
    });
    if (!membership)
      throw new LegalActionError(
        "O responsável selecionado não pertence a este tenant",
        400,
      );
  }
  // Fase 1.2G (Achado 1) — GeneratedDocument é tenant-herdado via `client`
  // (não tem coluna própria de tenantId), então a checagem precisa passar
  // pela relação `client: { tenantId }`. A quantidade encontrada tem que
  // bater exatamente com a quantidade de ids ÚNICOS recebidos — qualquer
  // documentId inexistente OU de outro tenant bloqueia a operação inteira
  // (nunca aceitar parcialmente).
  if (documentIds && documentIds.length) {
    const uniqueIds = [...new Set(documentIds)];
    const found = await prisma.generatedDocument.findMany({
      where: { id: { in: uniqueIds }, client: { tenantId } },
      select: { id: true },
    });
    if (found.length !== uniqueIds.length) {
      throw new LegalActionError(
        "Um ou mais documentos informados não foram encontrados",
        404,
      );
    }
  }
}

export async function getLegalAction(
  id: number,
  tenantId: string,
): Promise<LegalActionDTO | null> {
  const action = await prisma.legalAction.findFirst({
    where: { id, tenantId },
    include: {
      ...buildActionInclude(tenantId),
      stageHistory: {
        orderBy: { createdAt: "desc" },
        include: {
          fromStage: { select: { name: true } },
          toStage: { select: { name: true } },
          changedBy: { select: { name: true } },
        },
      },
    },
  });
  if (!action) return null;
  return {
    ...toDTO(action),
    history: action.stageHistory.map((item) => ({
      id: item.id,
      fromStage: item.fromStage?.name ?? null,
      toStage: item.toStage.name,
      changedBy: item.changedBy?.name ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

export async function createLegalAction(
  input: LegalActionCreateInput,
  tenantId: string,
  actorId: number,
): Promise<LegalActionDTO> {
  let stageId = input.stageId;
  if (!stageId) {
    stageId = (
      await prisma.legalActionStage.findFirst({
        where: { key: "NOVA", tenantId },
      })
    )?.id;
  }
  if (!stageId)
    throw new LegalActionError("A etapa inicial do Kanban não foi configurada");
  await assertRelations(
    tenantId,
    input.clientId,
    input.processId,
    stageId,
    input.responsibleId,
    input.documentIds,
  );

  const id = await prisma.$transaction(async (tx) => {
    const action = await tx.legalAction.create({
      data: {
        tenantId,
        title: input.title,
        actionType: input.actionType,
        clientId: input.clientId,
        processId: input.processId ?? null,
        responsibleId: input.responsibleId ?? null,
        stageId,
        priority: input.priority,
        contractSignedAt: input.contractSignedAt
          ? parseBrazilDate(input.contractSignedAt)
          : null,
        dueDate: input.dueDate ? parseBrazilDate(input.dueDate) : null,
        description: input.description ?? null,
        notes: input.notes ?? null,
        createdById: actorId,
        checklist: {
          create: input.checklist.map((item, position) => ({
            ...item,
            position,
          })),
        },
        documents: { connect: input.documentIds.map((id) => ({ id })) },
      },
    });
    await tx.legalActionStageHistory.create({
      data: { actionId: action.id, toStageId: stageId!, changedById: actorId },
    });
    await recordAudit(
      {
        actorId,
        action: "CREATE",
        entityType: "LegalAction",
        entityId: action.id,
        changes: {
          clientId: input.clientId,
          processId: input.processId ?? null,
          stageId,
        },
      },
      tx,
    );
    return action.id;
  });
  const result = await getLegalAction(id, tenantId);
  if (!result) throw new LegalActionError("Ação não encontrada", 404);
  return result;
}

export async function updateLegalAction(
  id: number,
  tenantId: string,
  input: LegalActionUpdateInput,
  actorId: number,
): Promise<LegalActionDTO> {
  const existing = await prisma.legalAction.findFirst({
    where: { id, tenantId },
  });
  if (!existing) throw new LegalActionError("Ação não encontrada", 404);
  const clientId = input.clientId ?? existing.clientId;
  const processId =
    input.processId === undefined ? existing.processId : input.processId;
  await assertRelations(
    tenantId,
    clientId,
    processId,
    undefined,
    input.responsibleId,
    input.documentIds,
  );

  await prisma.$transaction(async (tx) => {
    const data: Prisma.LegalActionUpdateInput = {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.actionType !== undefined && { actionType: input.actionType }),
      ...(input.priority !== undefined && { priority: input.priority }),
      ...(input.description !== undefined && {
        description: input.description ?? null,
      }),
      ...(input.notes !== undefined && { notes: input.notes ?? null }),
      ...(input.contractSignedAt !== undefined && {
        contractSignedAt: input.contractSignedAt
          ? parseBrazilDate(input.contractSignedAt)
          : null,
      }),
      ...(input.dueDate !== undefined && {
        dueDate: input.dueDate ? parseBrazilDate(input.dueDate) : null,
      }),
      ...(input.clientId !== undefined && {
        client: { connect: { id: input.clientId } },
      }),
      ...(input.processId !== undefined && {
        process: input.processId
          ? { connect: { id: input.processId } }
          : { disconnect: true },
      }),
      ...(input.responsibleId !== undefined && {
        responsible: input.responsibleId
          ? { connect: { id: input.responsibleId } }
          : { disconnect: true },
      }),
      ...(input.documentIds !== undefined && {
        documents: {
          set: input.documentIds.map((documentId) => ({ id: documentId })),
        },
      }),
    };
    await tx.legalAction.update({ where: { id }, data });
    if (input.checklist !== undefined) {
      await tx.legalActionChecklistItem.deleteMany({ where: { actionId: id } });
      if (input.checklist.length) {
        await tx.legalActionChecklistItem.createMany({
          data: input.checklist.map((item, position) => ({
            actionId: id,
            title: item.title,
            completed: item.completed,
            position,
          })),
        });
      }
    }
    await recordAudit(
      {
        actorId,
        action: "UPDATE",
        entityType: "LegalAction",
        entityId: id,
        changes: input as Prisma.InputJsonValue,
      },
      tx,
    );
  });
  const result = await getLegalAction(id, tenantId);
  if (!result) throw new LegalActionError("Ação não encontrada", 404);
  return result;
}

export async function moveLegalAction(
  id: number,
  tenantId: string,
  stageId: number,
  actorId: number,
): Promise<LegalActionDTO> {
  const existing = await prisma.legalAction.findFirst({
    where: { id, tenantId },
  });
  if (!existing) throw new LegalActionError("Ação não encontrada", 404);
  await assertRelations(
    tenantId,
    existing.clientId,
    existing.processId,
    stageId,
  );
  if (existing.stageId !== stageId) {
    await prisma.$transaction(async (tx) => {
      await tx.legalAction.update({ where: { id }, data: { stageId } });
      await tx.legalActionStageHistory.create({
        data: {
          actionId: id,
          fromStageId: existing.stageId,
          toStageId: stageId,
          changedById: actorId,
        },
      });
      await recordAudit(
        {
          actorId,
          action: "MOVE_STAGE",
          entityType: "LegalAction",
          entityId: id,
          changes: { fromStageId: existing.stageId, toStageId: stageId },
        },
        tx,
      );
    });
  }
  const result = await getLegalAction(id, tenantId);
  if (!result) throw new LegalActionError("Ação não encontrada", 404);
  return result;
}

export async function deleteLegalAction(
  id: number,
  tenantId: string,
  actorId: number,
) {
  const existing = await prisma.legalAction.findFirst({
    where: { id, tenantId },
  });
  if (!existing) throw new LegalActionError("Ação não encontrada", 404);
  await prisma.$transaction(async (tx) => {
    await recordAudit(
      {
        actorId,
        action: "DELETE",
        entityType: "LegalAction",
        entityId: id,
        changes: { clientId: existing.clientId, stageId: existing.stageId },
      },
      tx,
    );
    await tx.legalAction.delete({ where: { id } });
  });
}

export async function listLegalActionStages(
  tenantId: string,
): Promise<LegalActionStageDTO[]> {
  return (
    await prisma.legalActionStage.findMany({
      where: { tenantId },
      orderBy: { sortOrder: "asc" },
    })
  ).map(stageDTO);
}

export async function createLegalActionStage(
  input: LegalActionStageCreateInput,
  tenantId: string,
  actorId: number,
) {
  const stage = await prisma.legalActionStage.create({
    data: { ...input, tenantId },
  });
  await recordAudit({
    actorId,
    action: "CREATE",
    entityType: "LegalActionStage",
    entityId: stage.id,
    changes: input,
  });
  return stageDTO(stage);
}

export async function updateLegalActionStage(
  id: number,
  tenantId: string,
  input: LegalActionStageUpdateInput,
  actorId: number,
) {
  const existing = await prisma.legalActionStage.findFirst({
    where: { id, tenantId },
    select: { id: true },
  });
  if (!existing) throw new LegalActionError("Etapa não encontrada", 404);
  const stage = await prisma.legalActionStage.update({
    where: { id },
    data: input,
  });
  await recordAudit({
    actorId,
    action: "UPDATE",
    entityType: "LegalActionStage",
    entityId: id,
    changes: input,
  });
  return stageDTO(stage);
}
