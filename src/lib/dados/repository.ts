/**
 * CRUD de DataImportBatch/DataImportRow/DataExportBatch + histórico
 * unificado (Configurações — Importação e exportação de dados > Histórico).
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteImportFile } from "./storage";
import type {
  BatchStatus,
  EmptyCellPolicy,
  EntityKind,
  ImportMode,
  RowStatus,
} from "./types";

const HISTORY_PAGE_SIZE = 20;

export interface CreateBatchInput {
  entityType: EntityKind;
  mode: ImportMode;
  emptyCellPolicy: EmptyCellPolicy;
  fileName: string;
  fileHash: string;
  storagePath: string;
  userId: number;
  tenantId: string;
  groupId?: string;
}

/**
 * Fase 1.2F (AUD-4) — `tenantId` obrigatório. `DataImportBatch.tenantId` já
 * existia no schema desde a Fase 1.1 (nullable) — a auditoria encontrou que
 * a MT-4 nunca chegou a gravá-lo, e a mitigação interina usada até aqui
 * ("criador é membro do tenant") tinha um furo real: um usuário MULTI-
 * MEMBERSHIP (membro de dois tenants) enxergava o PRÓPRIO lote em qualquer
 * um dos dois, mesmo tendo criado o lote operando como o outro. Gravar o
 * tenant ativo de verdade no momento da criação fecha isso — sem migração
 * nova, só passou a usar a coluna que já existia.
 */
export async function createImportBatch(input: CreateBatchInput) {
  return prisma.dataImportBatch.create({
    data: {
      tenantId: input.tenantId,
      entityType: input.entityType,
      mode: input.mode,
      emptyCellPolicy: input.emptyCellPolicy,
      fileName: input.fileName,
      fileHash: input.fileHash,
      storagePath: input.storagePath,
      userId: input.userId,
      groupId: input.groupId ?? null,
      status: "PENDING",
    },
  });
}

export async function saveColumnMapping(
  batchId: number,
  mapping: Record<string, string | null>,
) {
  return prisma.dataImportBatch.update({
    where: { id: batchId },
    data: { columnMapping: mapping as Prisma.InputJsonValue },
  });
}

export async function getImportBatch(batchId: number, tenantId: string) {
  return prisma.dataImportBatch.findFirst({
    where: { id: batchId, tenantId },
    include: { user: { select: { name: true } } },
  });
}

export async function findRecentImportByHash(
  entityType: EntityKind,
  fileHash: string,
  tenantId: string,
) {
  return prisma.dataImportBatch.findFirst({
    where: {
      entityType,
      fileHash,
      tenantId,
      status: { in: ["COMPLETED", "COMPLETED_WITH_ERRORS"] },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, createdRows: true, updatedRows: true },
  });
}

export async function listImportRows(
  batchId: number,
  opts: { page?: number; pageSize?: number; status?: RowStatus } = {},
) {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = opts.pageSize ?? 50;
  const where: Prisma.DataImportRowWhereInput = { batchId };
  if (opts.status) where.status = opts.status;

  const [total, rows] = await Promise.all([
    prisma.dataImportRow.count({ where }),
    prisma.dataImportRow.findMany({
      where,
      orderBy: { rowNumber: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { total, page, pageSize, rows };
}

export async function setBatchStatus(
  batchId: number,
  status: BatchStatus,
  extra: Prisma.DataImportBatchUpdateInput = {},
) {
  return prisma.dataImportBatch.update({
    where: { id: batchId },
    data: { status, ...extra },
  });
}

/**
 * Feature-031.4 — reivindica o lote para execução, de forma atômica:
 * VALIDATED → PROCESSING numa única instrução. Sem isso, dois POSTs seguidos
 * (clique duplo, nova tentativa depois de um timeout) passavam os dois pela
 * checagem de status e executavam todas as linhas — acordo não tem identidade
 * natural e era criado em dobro, com parcelas em dobro no Financeiro.
 * `false` = outro pedido já pegou (ou o lote não está validado).
 */
export async function claimBatchForExecution(
  batchId: number,
  tenantId: string,
): Promise<boolean> {
  const { count } = await prisma.dataImportBatch.updateMany({
    where: { id: batchId, tenantId, status: "VALIDATED" },
    data: { status: "PROCESSING", startedAt: new Date(), finishedAt: null },
  });
  return count === 1;
}

/** Mesma reivindicação para a importação completa: as 3 planilhas passam
 * juntas para PROCESSING ou nenhuma passa (transação). */
export async function claimGroupForExecution(
  groupId: string,
  tenantId: string,
  expected: number,
): Promise<boolean> {
  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.dataImportBatch.updateMany({
        where: { groupId, tenantId, status: "VALIDATED" },
        data: { status: "PROCESSING", startedAt: new Date(), finishedAt: null },
      });
      if (count !== expected) throw new ClaimLostError();
    });
    return true;
  } catch (error) {
    if (error instanceof ClaimLostError) return false;
    throw error;
  }
}

class ClaimLostError extends Error {}

export async function recordExportBatch(input: {
  entityType: string;
  fileName: string;
  filters: unknown;
  rowCount: number;
  userId: number;
  tenantId: string;
}) {
  return prisma.dataExportBatch.create({
    data: {
      tenantId: input.tenantId,
      entityType: input.entityType,
      fileName: input.fileName,
      filters: (input.filters ?? {}) as Prisma.InputJsonValue,
      rowCount: input.rowCount,
      userId: input.userId,
    },
  });
}

export interface HistoryEntry {
  id: number;
  kind: "import" | "export";
  entityType: string;
  fileName: string;
  status: string | null;
  rowCount: number;
  userName: string | null;
  createdAt: string;
}

/**
 * Histórico combinado (import + export), ordenado por data. Simples
 * merge-then-slice — volume esperado é baixo (escritório único), não
 * justifica um cursor composto entre as duas tabelas.
 */
/**
 * Fase 1.2F (AUD-4) — filtra pela coluna `tenantId` real (já existia no
 * schema desde a Fase 1.1; a mitigação anterior via membership do criador
 * tinha um furo real para usuário multi-membership, ver `createImportBatch`).
 */
export async function listHistory(
  tenantId: string,
  opts: { page?: number; pageSize?: number } = {},
): Promise<{
  items: HistoryEntry[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = opts.pageSize ?? HISTORY_PAGE_SIZE;
  const take = page * pageSize;

  const [imports, exportsRows, importTotal, exportTotal] = await Promise.all([
    prisma.dataImportBatch.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take,
      include: { user: { select: { name: true } } },
    }),
    prisma.dataExportBatch.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take,
      include: { user: { select: { name: true } } },
    }),
    prisma.dataImportBatch.count({ where: { tenantId } }),
    prisma.dataExportBatch.count({ where: { tenantId } }),
  ]);

  const merged: HistoryEntry[] = [
    ...imports.map((b) => ({
      id: b.id,
      kind: "import" as const,
      entityType: b.entityType,
      fileName: b.fileName,
      status: b.status,
      rowCount: b.totalRows,
      userName: b.user?.name ?? null,
      createdAt: b.createdAt.toISOString(),
    })),
    ...exportsRows.map((e) => ({
      id: e.id,
      kind: "export" as const,
      entityType: e.entityType,
      fileName: e.fileName,
      status: null,
      rowCount: e.rowCount,
      userName: e.user?.name ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice((page - 1) * pageSize, page * pageSize);

  return { items: merged, total: importTotal + exportTotal, page, pageSize };
}

/**
 * Roda no boot do servidor (`instrumentation.ts`): um lote preso em
 * PROCESSING/VALIDATING sem progresso recente sobreviveu a uma queda do
 * processo (deploy do Watchtower, OOM) — marca como FAILED em vez de deixar
 * "processando" para sempre sem ninguém retomando o trabalho.
 */
export async function reconcileStuckBatches(
  staleMinutes: number,
): Promise<number> {
  const staleBefore = new Date(Date.now() - staleMinutes * 60_000);
  const result = await prisma.dataImportBatch.updateMany({
    where: {
      status: { in: ["PROCESSING", "VALIDATING"] },
      updatedAt: { lt: staleBefore },
    },
    data: {
      status: "FAILED",
      errorMessage: "Interrompido por reinício do servidor.",
      finishedAt: new Date(),
    },
  });
  return result.count;
}

/** Apaga do disco os arquivos originais de lotes já terminais há mais de `retentionHours` — os metadados continuam no histórico. */
export async function cleanupOldImportFiles(
  retentionHours: number,
): Promise<number> {
  const cutoff = new Date(Date.now() - retentionHours * 60 * 60_000);
  const batches = await prisma.dataImportBatch.findMany({
    where: {
      storagePath: { not: null },
      status: {
        in: [
          "COMPLETED",
          "COMPLETED_WITH_ERRORS",
          "CANCELED",
          "FAILED",
          "ROLLED_BACK",
          "VALIDATED",
        ],
      },
      OR: [
        { finishedAt: { lt: cutoff } },
        { finishedAt: null, updatedAt: { lt: cutoff } },
      ],
    },
    select: { id: true, storagePath: true },
  });
  for (const batch of batches) {
    await deleteImportFile(batch.storagePath);
    await prisma.dataImportBatch.update({
      where: { id: batch.id },
      data: { storagePath: null },
    });
  }
  return batches.length;
}
