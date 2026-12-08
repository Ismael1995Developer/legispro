/**
 * Repositório do módulo de Processos — PostgreSQL (Prisma).
 * CRUD de processos (paginado + stats) e dos sub-recursos prazos (Deadline) e
 * audiências (Hearing). O status do prazo é derivado em `computeDeadlineStatus`.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import { parseBrazilDate } from "@/lib/acordos/status";
import { decimalToNumberOrNull } from "@/lib/money";
import { parseDateTimeInput } from "@/lib/datas";
import {
  Prisma,
  type Deadline,
  type Hearing,
  type PrismaClient,
  type Process,
} from "@prisma/client";
import { cnjValidationMessage, isValidCnjFormat, onlyDigits } from "./cnj";
import { runInTransaction } from "@/lib/db-transaction";
import {
  keepUnchangedSources,
  parseFieldSources,
  type FieldSources,
} from "./field-sources";
import { resolveRemindersByTarget } from "@/lib/reminders/repository";
import {
  assertActiveMembers,
  assertAllFound,
} from "@/lib/tenant/assert-in-tenant";
import {
  assertActiveProcessSlot,
  INACTIVE_PROCESS,
  withQuotaLock,
} from "@/lib/modules/quotas";
import { computeDeadlineStatus } from "./deadline-status";
import { departmentDataForCreate } from "@/lib/organizacao/departamentos";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  isRecordInScope,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import type {
  DeadlineDTO,
  HearingDTO,
  ProcessDetailDTO,
  ProcessDTO,
  ProcessListFilters,
  ProcessListResult,
} from "./types";
import type {
  DeadlineCreateInput,
  DeadlineUpdateInput,
  HearingCreateInput,
  HearingUpdateInput,
  ProcessCreateInput,
  ProcessUpdateInput,
} from "./validation";

const PAGE_SIZE = 20;

type ProcessDb = PrismaClient | Prisma.TransactionClient;

/** Feature-031.1 — partes contrárias, etiquetas e advogado responsável
 * recebidos do corpo precisam ser do escritório da sessão (a FK sozinha só
 * garante que o id existe, não de quem ele é). */
async function assertProcessRelations(
  db: ProcessDb,
  tenantId: string,
  rel: {
    adversePartyIds?: number[] | null;
    tagIds?: number[] | null;
    responsibleLawyerId?: number | null;
  },
): Promise<void> {
  const parties = rel.adversePartyIds ?? [];
  if (parties.length) {
    const found = await db.adverseParty.findMany({
      where: { id: { in: parties }, tenantId },
      select: { id: true },
    });
    assertAllFound(parties, found, "Parte contrária não encontrada");
  }
  const tags = rel.tagIds ?? [];
  if (tags.length) {
    const found = await db.tag.findMany({
      where: { id: { in: tags }, tenantId },
      select: { id: true },
    });
    assertAllFound(tags, found, "Etiqueta não encontrada");
  }
  await assertActiveMembers(db, tenantId, [rel.responsibleLawyerId]);
}

/** Erro de recurso inexistente — `handleApiError` o mapeia para HTTP 404. */
export class NotFoundError extends Error {
  status = 404;
  constructor(message = "Recurso não encontrado") {
    super(message);
  }
}

/** Vínculo existente impede a exclusão — mesmo espírito de `ClientConflictError`. */
export class ProcessConflictError extends Error {
  status = 409;
}

/** Violação de regra de negócio na validação de processNumber/status. */
export class ProcessValidationError extends Error {
  status = 400;
}

/** Etapa 3A: dígito verificador do CNJ (módulo 97). Vale para número novo
 * ou alterado; processo antigo que não muda o número não é bloqueado. */
function assertCnjCheckDigits(processNumber: string | null | undefined) {
  const digits = onlyDigits(processNumber);
  if (!digits) return;
  const message = cnjValidationMessage(digits);
  if (message) throw new ProcessValidationError(message);
}

/**
 * Etapa 3A: um CNJ só uma vez por escritório. A trava (por escritório e
 * número) vale até o fim da transação do chamador: dois cadastros
 * simultâneos do mesmo CNJ não passam juntos.
 */
async function assertUniqueCnj(
  db: ProcessDb,
  tenantId: string,
  digits: string,
  exceptId?: number,
): Promise<void> {
  const lockKey = `${tenantId}:${digits}`;
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"legispro:process-cnj"}), hashtext(${lockKey}))`;
  const duplicate = await db.process.findFirst({
    where: {
      tenantId,
      processNumber: digits,
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new ProcessConflictError(
      "Este número de processo já está cadastrado no escritório.",
    );
  }
}

/** CNJ é opcional só quando status = "pre_protocolo" (contrato assinado,
 * inicial ainda não protocolada) — qualquer outro status exige um CNJ válido
 * (20 dígitos). Verificado aqui, não no Zod: um PATCH parcial pode mudar só
 * um dos dois campos — só o repositório sabe a combinação efetiva (novo
 * valor ou o que já está salvo). */
function assertProcessNumberRule(
  status: string,
  processNumber: string | null | undefined,
) {
  if (status === "pre_protocolo") return;
  const digits = (processNumber ?? "").replace(/\D/g, "");
  if (digits.length === 0) {
    throw new ProcessValidationError(
      "Informe o número do processo (CNJ) — só pré-processos (aguardando protocolo) podem ficar sem número.",
    );
  }
  if (digits.length !== 20) {
    throw new ProcessValidationError("Número CNJ deve ter 20 dígitos");
  }
}

export interface AdversePartyRef {
  id: number;
  name: string;
  type: string;
  document: string | null;
}

type ProcessWithRels = Process & {
  client?: { name: string } | null;
  responsibleLawyer?: { name: string } | null;
  department?: { name: string } | null;
  adverseParties?: AdversePartyRef[];
  tags?: { id: number; name: string; color: string; archived: boolean }[];
};

const adversePartySelect = {
  select: { id: true, name: true, type: true, document: true },
} as const;
type HearingWithRel = Hearing & { responsible?: { name: string } | null };
type DeadlineWithRel = Deadline & { responsible?: { name: string } | null };

function toProcessDTO(p: ProcessWithRels): ProcessDTO {
  const {
    client,
    responsibleLawyer,
    department,
    adverseParties,
    tags,
    createdAt,
    updatedAt,
    claimValue,
    ...rest
  } = p;
  return {
    ...rest,
    claimValue: decimalToNumberOrNull(claimValue),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    clientName: client?.name ?? null,
    responsibleLawyerName: responsibleLawyer?.name ?? null,
    departmentName: department?.name ?? null,
    adverseParties: adverseParties ?? [],
    tags: tags ?? [],
  };
}

function toDeadlineDTO(d: DeadlineWithRel, now = new Date()): DeadlineDTO {
  const { dueDate, completedAt, createdAt, updatedAt, responsible, ...rest } =
    d;
  return {
    ...rest,
    dueDate: dueDate.toISOString(),
    completedAt: completedAt ? completedAt.toISOString() : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    status: computeDeadlineStatus(dueDate, completedAt, now),
    responsibleName: responsible?.name ?? null,
  };
}

function toHearingDTO(h: HearingWithRel): HearingDTO {
  const { date, createdAt, updatedAt, responsible, ...rest } = h;
  return {
    ...rest,
    date: date.toISOString(),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    responsibleName: responsible?.name ?? null,
  };
}

/** Fase 1.2D (MT-3) — `findFirst({ id, tenantId })`, nunca `findUnique({ id })`
 * cru: um `processId` de outro tenant precisa virar 404, nunca confirmar
 * que o processo existe. */
async function ensureProcess(
  processId: number,
  tenantId: string,
): Promise<void> {
  const exists = await prisma.process.findFirst({
    where: { id: processId, tenantId },
    select: { id: true },
  });
  if (!exists) throw new NotFoundError("Processo não encontrado");
}

/** Dono do processo (`responsibleLawyerId`) — usado pela checagem de escopo
 * (RBAC) antes de criar prazo/audiência num processo existente, sem precisar
 * carregar a ficha completa (`getProcessDetail`). */
export async function getProcessOwner(
  processId: number,
  tenantId: string,
): Promise<{
  responsibleLawyerId: number | null;
  departmentId: number | null;
  departmentSource: string | null;
} | null> {
  return prisma.process.findFirst({
    where: { id: processId, tenantId },
    select: {
      responsibleLawyerId: true,
      departmentId: true,
      departmentSource: true,
    },
  });
}

/** Processo fora do escritório (404) ou fora do escopo de quem pede (403). */
export class ProcessAccessError extends Error {
  constructor(
    message: string,
    readonly status: 403 | 404,
  ) {
    super(message);
    this.name = "ProcessAccessError";
  }
}

/**
 * PR 1C — dados ligados a um processo (honorários, parceiros e repasses,
 * valores, sucumbência) seguem o escopo do PRÓPRIO processo. Sem isso, quem
 * tem `processes:VIEW` só dos seus processos lia esses dados de qualquer
 * processo do escritório pelo id. `scope`/`scopeCtx` são os de
 * `requireTenantPermission("processes", <ação>)`: leitura confere o escopo de
 * VIEW, escrita o de EDIT. Mesmas respostas da ficha do processo.
 */
export async function assertProcessInScope(
  processId: number,
  access: {
    tenant: { tenantId: string };
    scope: PermissionScope;
    scopeCtx: ScopeContext;
  },
): Promise<void> {
  const owner = await getProcessOwner(processId, access.tenant.tenantId);
  if (!owner) throw new ProcessAccessError("Processo não encontrado.", 404);
  if (!isRecordInScope(access.scope, owner, access.scopeCtx)) {
    throw new ProcessAccessError(
      "Você não tem permissão sobre este processo.",
      403,
    );
  }
}

/* ------------------------------ Processo ----------------------------- */

export async function listProcesses(
  filters: ProcessListFilters,
  tenantId: string,
  scopeWhere?: Prisma.ProcessWhereInput,
): Promise<ProcessListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.ProcessWhereInput = { tenantId };
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.area) where.area = filters.area;
  if (filters.status) where.status = filters.status;
  else if (filters.excludeArchived) where.status = { not: "arquivado" };
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const q = filters.q.trim();
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { processNumber: { contains: digits || q } },
      { opposingParty: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { client: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (filters.tagIds && filters.tagIds.length > 0) {
    where.tags = { some: { id: { in: filters.tagIds } } };
  }
  // A5.1A: filtros de departamento e responsável (sempre junto do escopo).
  if (filters.departmentId) where.departmentId = filters.departmentId;
  if (filters.responsibleLawyerId) {
    where.responsibleLawyerId = filters.responsibleLawyerId;
  }
  // Escopo (RBAC) combinado por AND — nunca deixar o OR da busca por texto
  // "engolir" o filtro de escopo (Épico 41: sempre filtrar na query).
  const scopedWhere: Prisma.ProcessWhereInput = scopeWhere
    ? { AND: [where, scopeWhere] }
    : where;
  // Fase 1.2: base para os contadores de estatística abaixo — sempre
  // tenantId + escopo, nunca só escopo (senão viraria estatística
  // cross-tenant), independente do texto livre digitado na busca.
  const statsBaseWhere: Prisma.ProcessWhereInput = scopeWhere
    ? { AND: [{ tenantId }, scopeWhere] }
    : { tenantId };

  const [total, rows, statsTotal, emAndamento, arquivado, finalizado] =
    await Promise.all([
      prisma.process.count({ where: scopedWhere }),
      prisma.process.findMany({
        where: scopedWhere,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          processNumber: true,
          clientId: true,
          area: true,
          status: true,
          priority: true,
          createdAt: true,
          client: { select: { name: true } },
          responsibleLawyer: { select: { name: true } },
          responsibleLawyerId: true,
          departmentId: true,
          department: { select: { name: true } },
          tags: {
            select: { id: true, name: true, color: true, archived: true },
          },
        },
      }),
      prisma.process.count({ where: statsBaseWhere }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "em_andamento" }] },
      }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "arquivado" }] },
      }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "finalizado" }] },
      }),
    ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    stats: { total: statsTotal, emAndamento, arquivado, finalizado },
    processes: rows.map((r) => ({
      id: r.id,
      processNumber: r.processNumber,
      clientId: r.clientId,
      clientName: r.client?.name ?? null,
      area: r.area,
      status: r.status,
      priority: r.priority,
      responsibleLawyerName: r.responsibleLawyer?.name ?? null,
      responsibleLawyerId: r.responsibleLawyerId,
      departmentId: r.departmentId,
      departmentName: r.department?.name ?? null,
      tags: r.tags,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function getProcessDetail(
  id: number,
  tenantId: string | null,
): Promise<ProcessDetailDTO | null> {
  const p = await prisma.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      department: { select: { name: true } },
      adverseParties: adversePartySelect,
      tags: { select: { id: true, name: true, color: true, archived: true } },
      deadlines: {
        orderBy: { dueDate: "asc" },
        include: { responsible: { select: { name: true } } },
      },
      hearings: {
        orderBy: { date: "desc" },
        include: { responsible: { select: { name: true } } },
      },
    },
  });
  if (!p) return null;

  const now = new Date();
  const { deadlines, hearings, ...processOnly } = p;
  return {
    ...toProcessDTO(processOnly),
    deadlines: deadlines.map((d) => toDeadlineDTO(d, now)),
    hearings: hearings.map(toHearingDTO),
  };
}

/** Entrada do cadastro: o processo validado e, no cadastro pelo CNJ, a
 * origem dos campos já conferida no servidor (`resolveFieldSources`). */
export type ProcessCreateData = ProcessCreateInput & {
  fieldSources?: FieldSources;
};

export async function createProcess(
  input: ProcessCreateData,
  tenantId: string | null,
  userId?: number,
  db: ProcessDb = prisma,
): Promise<ProcessDTO> {
  // BUG-002: processo ativo conta na cota do plano. Checagem e inserção
  // na mesma transação, sob a trava da cota do escritório.
  const status = input.status ?? "em_andamento";
  if (tenantId && !INACTIVE_PROCESS.includes(status)) {
    return withQuotaLock(db, tenantId, "activeProcesses", (tx) =>
      createProcessUnlocked(input, tenantId, userId, tx),
    );
  }
  // Etapa 3A: com CNJ, a checagem de duplicidade precisa de transação.
  if (tenantId && onlyDigits(input.processNumber)) {
    return runInTransaction(db, (tx) =>
      createProcessUnlocked(input, tenantId, userId, tx),
    );
  }
  return createProcessUnlocked(input, tenantId, userId, db);
}

async function createProcessUnlocked(
  input: ProcessCreateData,
  tenantId: string | null,
  userId: number | undefined,
  db: ProcessDb,
): Promise<ProcessDTO> {
  assertProcessNumberRule(input.status ?? "em_andamento", input.processNumber);
  assertCnjCheckDigits(input.processNumber);
  const cnj = onlyDigits(input.processNumber);
  if (tenantId && cnj) await assertUniqueCnj(db, tenantId, cnj);
  if (tenantId) {
    const status = input.status ?? "em_andamento";
    if (status !== "arquivado" && status !== "finalizado") {
      await assertActiveProcessSlot(db, tenantId);
    }
    // Fase 1.2O: cliente precisa pertencer ao MESMO tenant — FK sozinha só
    // garante que o cliente existe, não que é deste tenant.
    const client = await db.client.findFirst({
      where: { id: input.clientId, tenantId },
      select: { id: true },
    });
    if (!client) throw new NotFoundError("Cliente não encontrado");
    await assertProcessRelations(db, tenantId, {
      adversePartyIds: input.adversePartyIds,
      tagIds: input.tagIds,
      responsibleLawyerId: input.responsibleLawyerId,
    });
  }
  const { adversePartyIds, tagIds, fieldSources, departmentId, ...data } =
    input;
  // A5.1A: todo processo novo nasce com departamento responsável.
  const department = await departmentDataForCreate(
    db,
    tenantId,
    userId,
    departmentId,
  );
  const p = await db.process.create({
    data: {
      ...data,
      ...department,
      ...(fieldSources && Object.keys(fieldSources).length
        ? { fieldSources: fieldSources as Prisma.InputJsonValue }
        : {}),
      tenantId,
      createdById: userId ?? null,
      ...(adversePartyIds && adversePartyIds.length
        ? { adverseParties: { connect: adversePartyIds.map((id) => ({ id })) } }
        : {}),
      ...(tagIds && tagIds.length
        ? { tags: { connect: tagIds.map((id) => ({ id })) } }
        : {}),
    },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      department: { select: { name: true } },
      adverseParties: adversePartySelect,
      tags: { select: { id: true, name: true, color: true, archived: true } },
    },
  });
  return toProcessDTO(p);
}

export async function updateProcess(
  id: number,
  tenantId: string | null,
  input: ProcessUpdateInput | Prisma.ProcessUncheckedUpdateInput,
  db: ProcessDb = prisma,
): Promise<ProcessDTO> {
  const { adversePartyIds, tagIds, ...data } = input as ProcessUpdateInput &
    Prisma.ProcessUncheckedUpdateInput;

  // Etapa 3A: editar um campo com origem registrada torna o valor manual.
  let sourcesUpdate: FieldSources | null = null;
  if (tenantId) {
    const owned = await db.process.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        fieldSources: true,
        tribunal: true,
        court: true,
        classe: true,
        state: true,
        area: true,
        claimValue: true,
      },
    });
    if (!owned) throw new NotFoundError("Processo não encontrado");
    if (owned.fieldSources) {
      sourcesUpdate = keepUnchangedSources(
        parseFieldSources(owned.fieldSources),
        owned,
        data as Record<string, unknown>,
      );
    }
    if (typeof data.clientId === "number") {
      const client = await db.client.findFirst({
        where: { id: data.clientId, tenantId },
        select: { id: true },
      });
      if (!client) throw new NotFoundError("Cliente não encontrado");
    }
    await assertProcessRelations(db, tenantId, {
      adversePartyIds: adversePartyIds as number[] | undefined,
      tagIds: tagIds as number[] | undefined,
      responsibleLawyerId:
        typeof data.responsibleLawyerId === "number"
          ? data.responsibleLawyerId
          : undefined,
    });
  }

  // BUG-002: desarquivar/reabrir volta a ocupar a cota de processos ativos.
  let reactivates = false;
  // Etapa 3A: número novo ou alterado passa pelo dígito verificador e pela
  // duplicidade no escritório.
  let cnjToCheck: string | null = null;
  if (data.status !== undefined || data.processNumber !== undefined) {
    const existing = await db.process.findUnique({
      where: { id },
      select: { status: true, processNumber: true },
    });
    if (!existing) throw new NotFoundError("Processo não encontrado");
    reactivates =
      typeof data.status === "string" &&
      INACTIVE_PROCESS.includes(existing.status) &&
      !INACTIVE_PROCESS.includes(data.status);
    assertProcessNumberRule(
      (data.status as string | undefined) ?? existing.status,
      data.processNumber !== undefined
        ? (data.processNumber as string | null)
        : existing.processNumber,
    );
    const nextCnj = onlyDigits(data.processNumber as string | null | undefined);
    if (nextCnj && nextCnj !== onlyDigits(existing.processNumber)) {
      assertCnjCheckDigits(nextCnj);
      if (tenantId) cnjToCheck = nextCnj;
    }
  }

  const write = (dbx: ProcessDb) =>
    dbx.process.update({
      where: { id },
      data: {
        ...data,
        ...(sourcesUpdate
          ? {
              fieldSources: Object.keys(sourcesUpdate).length
                ? (sourcesUpdate as Prisma.InputJsonValue)
                : Prisma.DbNull,
            }
          : {}),
        ...(adversePartyIds !== undefined
          ? {
              adverseParties: {
                set: (adversePartyIds as number[]).map((pid) => ({ id: pid })),
              },
            }
          : {}),
        ...(tagIds !== undefined
          ? { tags: { set: (tagIds as number[]).map((tid) => ({ id: tid })) } }
          : {}),
      },
      include: {
        client: { select: { name: true } },
        responsibleLawyer: { select: { name: true } },
        adverseParties: adversePartySelect,
        tags: { select: { id: true, name: true, color: true, archived: true } },
      },
    });
  const persist = async (dbx: ProcessDb) => {
    if (cnjToCheck && tenantId)
      await assertUniqueCnj(dbx, tenantId, cnjToCheck, id);
    return write(dbx);
  };
  const p =
    reactivates && tenantId
      ? await withQuotaLock(db, tenantId, "activeProcesses", async (tx) => {
          await assertActiveProcessSlot(tx, tenantId);
          return persist(tx);
        })
      : cnjToCheck
        ? await runInTransaction(db, persist)
        : await write(db);
  return toProcessDTO(p);
}

/**
 * Transição Pré-processo → Protocolado (Épico 10): informa o CNJ, muda o
 * status e — quando o pré-processo nasceu de um contrato assinado — move a
 * Ação "Protocolar inicial" para a etapa "Protocolada" e resolve o lembrete
 * relacionado. Tudo numa transação: ou a transição inteira acontece, ou nada.
 * Processos sem contrato de origem (criados manualmente) só têm o próprio
 * status/CNJ atualizados — não há Ação/Lembrete pra tocar.
 */
export async function protocolProcess(
  id: number,
  tenantId: string,
  processNumber: string,
  actorId: number,
): Promise<ProcessDetailDTO> {
  const digits = onlyDigits(processNumber);
  if (!isValidCnjFormat(digits)) {
    throw new ProcessValidationError("Número CNJ deve ter 20 dígitos");
  }
  assertCnjCheckDigits(digits);

  const existing = await prisma.process.findFirst({
    where: { id, tenantId },
    select: { id: true, status: true, contractId: true },
  });
  if (!existing) throw new NotFoundError("Processo não encontrado");
  if (existing.status !== "pre_protocolo") {
    throw new ProcessValidationError(
      "Este processo não está aguardando protocolo.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await assertUniqueCnj(tx, tenantId, digits, id);
    await tx.process.update({
      where: { id },
      data: { processNumber: digits, status: "em_andamento" },
    });
    await recordAudit(
      {
        actorId,
        action: "PROCESS_PROTOCOL_NUMBER_ADDED",
        entityType: "Process",
        entityId: id,
        changes: { processNumber: digits },
      },
      tx,
    );
    await recordAudit(
      {
        actorId,
        action: "PROCESS_PROTOCOLLED",
        entityType: "Process",
        entityId: id,
        changes: {},
      },
      tx,
    );

    if (!existing.contractId) return;
    // Fase 1.2D (MT-3): `contractId` já é único globalmente, mas o `where`
    // explícito com `tenantId` blinda contra um refactor futuro que troque
    // a origem do contractId. `LegalActionStage` é catálogo por tenant
    // (`@@unique([tenantId, key])`) — sem o filtro, `findFirst` poderia
    // pegar a etapa "PROTOCOLADA" de OUTRO tenant.
    const legalAction = await tx.legalAction.findFirst({
      where: { contractId: existing.contractId, tenantId },
      select: { id: true, stageId: true },
    });
    if (!legalAction) return;

    const stage = await tx.legalActionStage.findFirst({
      where: { key: "PROTOCOLADA", tenantId },
      select: { id: true },
    });
    if (!stage) return;

    await tx.legalAction.update({
      where: { id: legalAction.id },
      data: { stageId: stage.id },
    });
    await tx.legalActionStageHistory.create({
      data: {
        actionId: legalAction.id,
        fromStageId: legalAction.stageId,
        toStageId: stage.id,
        changedById: actorId,
      },
    });
    await recordAudit(
      {
        actorId,
        action: "INITIAL_ACTION_COMPLETED",
        entityType: "LegalAction",
        entityId: legalAction.id,
        changes: { processId: id },
      },
      tx,
    );

    await resolveRemindersByTarget(
      "LEGAL_ACTION",
      legalAction.id,
      tenantId,
      actorId,
      tx,
    );
  });

  const result = await getProcessDetail(id, tenantId);
  if (!result) throw new NotFoundError("Processo não encontrado");
  return result;
}

/** Exclusão bloqueada se houver qualquer vínculo — mesmo padrão de `deleteClient`.
 * Antes desta função o `deleteProcess` não tinha essa guarda (confiava só no
 * `onDelete` do banco); a rota manual de exclusão nunca chamou esse caminho
 * sem confirmação, mas a reversão de importação em massa precisa da checagem
 * explícita para nunca apagar um processo que já ganhou vínculos. */
export async function countProcessDependents(
  id: number,
  tenantId: string | null,
  db: ProcessDb = prisma,
): Promise<number> {
  const process = await db.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    select: {
      // BUG-006: TODAS as relações que apontam para Process (ver o mapa em
      // docs/reliability/BUGS.md). As `Cascade` (honorários, parceiros)
      // sumiam sem aviso; as `Restrict` (valores, eventos, casos) viravam
      // erro de FK (500).
      succumbencyFee: { select: { id: true } },
      _count: {
        select: {
          deadlines: true,
          hearings: true,
          financialEntries: true,
          generatedDocuments: true,
          attendances: true,
          agendaEvents: true,
          agreements: true,
          legalActions: true,
          feeConfigurations: true,
          partnerLawyers: true,
          clientCaseReceipts: true,
          workflowInstances: true,
          judicialEvents: true,
          courtPublications: true,
          processValues: true,
        },
      },
    },
  });
  if (!process) return 0;
  return (
    (process.succumbencyFee ? 1 : 0) +
    Object.values(process._count).reduce((total, count) => total + count, 0)
  );
}

export async function deleteProcess(
  id: number,
  tenantId: string | null,
  actorId?: number,
): Promise<void> {
  const process = await prisma.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    select: { processNumber: true },
  });
  if (!process) throw new NotFoundError("Processo não encontrado");

  const conflict = () =>
    new ProcessConflictError(
      "O processo possui vínculos (prazos, audiências, financeiro, documentos, acordos, etc.). Não é possível excluir.",
    );

  // BUG-006: contagem e exclusão na MESMA transação; se ainda assim o banco
  // recusar por FK (relação nova fora da contagem), responde 409, não 500.
  await prisma
    .$transaction(async (tx) => {
      if ((await countProcessDependents(id, tenantId, tx)) > 0)
        throw conflict();
      if (actorId) {
        await recordAudit(
          {
            actorId,
            action: "DELETE",
            entityType: "Process",
            entityId: id,
            changes: { processNumber: process.processNumber },
          },
          tx,
        );
      }
      await tx.process.delete({ where: { id } });
    })
    .catch((error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      ) {
        throw conflict();
      }
      throw error;
    });
}

/* ------------------------------- Prazos ------------------------------ */

export async function addDeadline(
  processId: number,
  tenantId: string,
  input: DeadlineCreateInput,
): Promise<DeadlineDTO> {
  await ensureProcess(processId, tenantId);
  await assertActiveMembers(prisma, tenantId, [input.responsibleId]);
  const d = await prisma.deadline.create({
    data: {
      processId,
      title: input.title,
      description: input.description ?? null,
      // Data civil (sem hora) — ancorada ao meio-dia -03:00, não meia-noite
      // UTC, senão o prazo exibe/vence um dia antes em São Paulo (BUG-005).
      // Mesmo helper já usado pelo Financeiro/Acordos.
      dueDate: parseBrazilDate(input.dueDate),
      priority: input.priority,
      responsibleId: input.responsibleId ?? null,
    },
    include: { responsible: { select: { name: true } } },
  });
  return toDeadlineDTO(d);
}

export async function updateDeadline(
  processId: number,
  tenantId: string,
  deadlineId: number,
  input: DeadlineUpdateInput,
  userId?: number,
): Promise<DeadlineDTO> {
  const existing = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId, process: { tenantId } },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Prazo não encontrado");
  await assertActiveMembers(prisma, tenantId, [input.responsibleId]);

  const data: Prisma.DeadlineUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined)
    data.description = input.description ?? null;
  if (input.dueDate !== undefined)
    data.dueDate = parseBrazilDate(input.dueDate); // BUG-005
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.responsibleId !== undefined)
    data.responsibleId = input.responsibleId ?? null;
  if (input.completed !== undefined) {
    data.completedAt = input.completed ? new Date() : null;
    data.completedById = input.completed ? (userId ?? null) : null;
  }

  const d = await prisma.deadline.update({
    where: { id: deadlineId },
    data,
    include: { responsible: { select: { name: true } } },
  });
  return toDeadlineDTO(d);
}

/** Dono efetivo do prazo, pra checagem de escopo antes de editar/excluir:
 * `responsibleId` do prazo quando setado (alguém específico cuida dele);
 * senão cai pro `responsibleLawyerId` do processo — a maioria dos prazos
 * não tem responsável próprio (campo opcional, pensado pra delegar a
 * alguém diferente do advogado do processo), e sem esse fallback um prazo
 * "de ninguém" fica intocável até por quem já responde pelo processo
 * inteiro (achado real ao validar a Rodada 6a: Secretaria do mesmo
 * departamento não conseguia editar prazo sem responsável). */
export async function getDeadlineOwner(
  processId: number,
  tenantId: string,
  deadlineId: number,
): Promise<{ ownerId: number | null } | null> {
  const deadline = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId, process: { tenantId } },
    select: {
      responsibleId: true,
      process: { select: { responsibleLawyerId: true } },
    },
  });
  if (!deadline) return null;
  return {
    ownerId: deadline.responsibleId ?? deadline.process.responsibleLawyerId,
  };
}

export async function deleteDeadline(
  processId: number,
  tenantId: string,
  deadlineId: number,
): Promise<void> {
  const existing = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId, process: { tenantId } },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Prazo não encontrado");
  await prisma.deadline.delete({ where: { id: deadlineId } });
}

/* ----------------------------- Audiências ---------------------------- */

/**
 * Feature-031.3 — o campo `datetime-local` manda "2026-09-30T14:30" (sem
 * fuso). `new Date()` lê isso na hora do SERVIDOR (UTC) e a audiência ficava
 * 3 h antes do digitado. Sem fuso vale a hora de São Paulo; com fuso ("Z",
 * "-03:00") vale o próprio instante; o que não for data e hora é recusado.
 */
function parseHearingDate(value: string): Date {
  const instant = parseDateTimeInput(value);
  if (!instant) {
    throw new ProcessValidationError(
      "Data e hora da audiência inválidas (use AAAA-MM-DDTHH:mm)",
    );
  }
  return instant;
}

export async function addHearing(
  processId: number,
  tenantId: string,
  input: HearingCreateInput,
): Promise<HearingDTO> {
  await ensureProcess(processId, tenantId);
  await assertActiveMembers(prisma, tenantId, [input.responsibleId]);
  // Audiência conferida a partir de uma comunicação: a comunicação precisa
  // ser do escritório e estar vinculada a ESTE processo (nunca de outro).
  if (input.sourcePublicationId) {
    const source = await prisma.courtPublication.findFirst({
      where: { id: input.sourcePublicationId, tenantId, processId },
      select: { id: true },
    });
    if (!source) {
      throw new ProcessValidationError(
        "A comunicação de origem não está vinculada a este processo.",
      );
    }
  }
  try {
    const h = await prisma.hearing.create({
      data: {
        processId,
        date: parseHearingDate(input.date),
        type: input.type,
        location: input.location ?? null,
        court: input.court ?? null,
        status: input.status ?? undefined,
        result: input.result ?? null,
        notes: input.notes ?? null,
        responsibleId: input.responsibleId ?? null,
        priority: input.priority,
        ...(input.sourcePublicationId
          ? { origin: "API", sourcePublicationId: input.sourcePublicationId }
          : {}),
      },
      include: { responsible: { select: { name: true } } },
    });
    return toHearingDTO(h);
  } catch (error) {
    if (
      input.sourcePublicationId &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ProcessConflictError(
        "Esta comunicação já gerou uma audiência neste processo.",
      );
    }
    throw error;
  }
}

/** Dono efetivo da audiência — mesmo fallback de `getDeadlineOwner` (ver
 * comentário lá): `responsibleId` da audiência quando setado, senão o
 * `responsibleLawyerId` do processo. */
export async function getHearingOwner(
  processId: number,
  tenantId: string,
  hearingId: number,
): Promise<{ ownerId: number | null } | null> {
  const hearing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId, process: { tenantId } },
    select: {
      responsibleId: true,
      process: { select: { responsibleLawyerId: true } },
    },
  });
  if (!hearing) return null;
  return {
    ownerId: hearing.responsibleId ?? hearing.process.responsibleLawyerId,
  };
}

export async function updateHearing(
  processId: number,
  tenantId: string,
  hearingId: number,
  input: HearingUpdateInput,
): Promise<HearingDTO> {
  const existing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId, process: { tenantId } },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Audiência não encontrada");
  await assertActiveMembers(prisma, tenantId, [input.responsibleId]);

  const data: Prisma.HearingUncheckedUpdateInput = {};
  if (input.date !== undefined) data.date = parseHearingDate(input.date);
  if (input.type !== undefined) data.type = input.type;
  if (input.location !== undefined) data.location = input.location ?? null;
  if (input.court !== undefined) data.court = input.court ?? null;
  if (input.status !== undefined) data.status = input.status;
  if (input.result !== undefined) data.result = input.result ?? null;
  if (input.notes !== undefined) data.notes = input.notes ?? null;
  if (input.responsibleId !== undefined)
    data.responsibleId = input.responsibleId ?? null;
  if (input.priority !== undefined) data.priority = input.priority;

  const h = await prisma.hearing.update({
    where: { id: hearingId },
    data,
    include: { responsible: { select: { name: true } } },
  });
  return toHearingDTO(h);
}

export async function deleteHearing(
  processId: number,
  tenantId: string,
  hearingId: number,
): Promise<void> {
  const existing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId, process: { tenantId } },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Audiência não encontrada");
  await prisma.hearing.delete({ where: { id: hearingId } });
}
