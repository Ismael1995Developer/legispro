import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import { recordAudit } from "@/lib/audit";
import {
  computeAgreementStatus,
  installmentDueDate,
  parseBrazilDate,
} from "./status";
import type {
  AgreementCreateInput,
  AgreementFilters,
  AgreementInstallmentUpdateInput,
  AgreementUpdateInput,
} from "./validation";
import type {
  AgreementDTO,
  AgreementInstallmentDTO,
  AgreementListResult,
  AgreementListRow,
} from "./types";

const PAGE_SIZE = 20;

export class AgreementError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const installmentInclude = {
  financialEntry: true,
  agreement: {
    include: {
      client: { select: { name: true, company: true } },
      process: { select: { processNumber: true } },
      responsible: { select: { name: true } },
    },
  },
} satisfies Prisma.AgreementInstallmentInclude;

type InstallmentWithRelations = Prisma.AgreementInstallmentGetPayload<{
  include: typeof installmentInclude;
}>;

function toInstallmentDTO(
  row: InstallmentWithRelations,
): AgreementInstallmentDTO {
  const entry = row.financialEntry;
  return {
    id: row.id,
    agreementId: row.agreementId,
    financialEntryId: row.financialEntryId,
    installmentNumber: row.installmentNumber,
    installmentTotal: entry.installmentTotal,
    amount: entry.amount,
    dueDate: entry.dueDate.toISOString(),
    paidAt: entry.paidAt?.toISOString() ?? null,
    paidAmount: entry.paidAmount,
    canceledAt: entry.canceledAt?.toISOString() ?? null,
    status: computeAgreementStatus(
      entry.dueDate,
      entry.paidAt,
      entry.canceledAt,
    ),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toListRow(row: InstallmentWithRelations): AgreementListRow {
  return {
    ...toInstallmentDTO(row),
    agreementNumber: row.agreement.agreementNumber,
    type: row.agreement.type as "receita" | "despesa",
    clientId: row.agreement.clientId,
    clientName: row.agreement.client.name,
    company: row.agreement.client.company,
    processId: row.agreement.processId,
    processNumber: row.agreement.process?.processNumber ?? null,
    responsibleId: row.agreement.responsibleId,
    responsibleName: row.agreement.responsible?.name ?? null,
  };
}

function saoPauloDayBounds(value = new Date()) {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    label.find((part) => part.type === type)?.value ?? "";
  const key = `${get("year")}-${get("month")}-${get("day")}`;
  return {
    start: new Date(`${key}T00:00:00-03:00`),
    end: new Date(`${key}T23:59:59.999-03:00`),
  };
}

function buildInstallmentWhere(
  filters: AgreementFilters,
): Prisma.AgreementInstallmentWhereInput {
  const where: Prisma.AgreementInstallmentWhereInput = { agreement: {} };
  const agreement: Prisma.AgreementWhereInput = {};
  if (filters.clientId) agreement.clientId = filters.clientId;
  if (filters.responsibleId) agreement.responsibleId = filters.responsibleId;
  if (filters.type) agreement.type = filters.type;
  if (filters.createdFrom || filters.createdTo) {
    agreement.createdAt = saoPauloDateRange(
      filters.createdFrom,
      filters.createdTo,
    );
  }
  if (filters.q) {
    const processNumber = filters.q.replace(/\D/g, "");
    agreement.OR = [
      { agreementNumber: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
      { client: { company: { contains: filters.q, mode: "insensitive" } } },
      ...(processNumber
        ? [
            {
              process: {
                processNumber: { contains: processNumber },
              },
            } satisfies Prisma.AgreementWhereInput,
          ]
        : []),
    ];
  }
  where.agreement = agreement;

  const entry: Prisma.FinancialEntryWhereInput = {};
  const dueDate: Prisma.DateTimeFilter<"FinancialEntry"> = {};
  if (filters.from || filters.to) {
    if (filters.from) dueDate.gte = parseBrazilDate(filters.from);
    if (filters.to) {
      const to = parseBrazilDate(filters.to);
      to.setUTCHours(23, 59, 59, 999);
      dueDate.lte = to;
    }
  }

  if (filters.status) {
    const { start, end } = saoPauloDayBounds();
    if (filters.status === "cancelado") entry.canceledAt = { not: null };
    if (filters.status === "pago") {
      entry.canceledAt = null;
      entry.paidAt = { not: null };
    }
    if (filters.status === "atrasado") {
      entry.canceledAt = null;
      entry.paidAt = null;
      dueDate.lt = start;
    }
    if (filters.status === "pendente") {
      entry.canceledAt = null;
      entry.paidAt = null;
      dueDate.gte = start;
      dueDate.lte = end;
    }
    if (filters.status === "previsto") {
      entry.canceledAt = null;
      entry.paidAt = null;
      dueDate.gt = end;
    }
  }
  if (Object.keys(dueDate).length > 0) entry.dueDate = dueDate;
  where.financialEntry = entry;
  return where;
}

function orderBy(
  filters: AgreementFilters,
): Prisma.AgreementInstallmentOrderByWithRelationInput[] {
  const direction = filters.direction;
  if (filters.sort === "amount")
    return [{ financialEntry: { amount: direction } }];
  if (filters.sort === "client")
    return [{ agreement: { client: { name: direction } } }];
  return [{ financialEntry: { dueDate: direction } }];
}

export async function listAgreements(
  filters: AgreementFilters,
): Promise<AgreementListResult> {
  const where = buildInstallmentWhere(filters);
  const shouldSortStatus = filters.sort === "status";
  const [total, rawRows, values] = await Promise.all([
    prisma.agreementInstallment.count({ where }),
    prisma.agreementInstallment.findMany({
      where,
      include: installmentInclude,
      orderBy: orderBy(filters),
      skip: shouldSortStatus ? undefined : (filters.page - 1) * PAGE_SIZE,
      take: shouldSortStatus ? undefined : PAGE_SIZE,
    }),
    prisma.agreementInstallment.findMany({
      where,
      select: { financialEntry: true },
    }),
  ]);

  const statusRank = {
    atrasado: 0,
    pendente: 1,
    previsto: 2,
    pago: 3,
    cancelado: 4,
  } as const;
  const rows = shouldSortStatus
    ? rawRows
        .sort((left, right) => {
          const leftStatus = computeAgreementStatus(
            left.financialEntry.dueDate,
            left.financialEntry.paidAt,
            left.financialEntry.canceledAt,
          );
          const rightStatus = computeAgreementStatus(
            right.financialEntry.dueDate,
            right.financialEntry.paidAt,
            right.financialEntry.canceledAt,
          );
          const result = statusRank[leftStatus] - statusRank[rightStatus];
          return filters.direction === "asc" ? result : -result;
        })
        .slice((filters.page - 1) * PAGE_SIZE, filters.page * PAGE_SIZE)
    : rawRows;

  const totals = { previsto: 0, pago: 0, pendente: 0, atrasado: 0 };
  for (const { financialEntry: entry } of values) {
    const status = computeAgreementStatus(
      entry.dueDate,
      entry.paidAt,
      entry.canceledAt,
    );
    if (status !== "cancelado") totals.previsto += entry.amount;
    if (status === "pago") totals.pago += entry.paidAmount ?? entry.amount;
    if (status === "previsto" || status === "pendente")
      totals.pendente += entry.amount;
    if (status === "atrasado") totals.atrasado += entry.amount;
  }

  return {
    rows: rows.map(toListRow),
    totals,
    total,
    page: filters.page,
    pageSize: PAGE_SIZE,
  };
}

async function assertRelations(clientId: number, processId?: number | null) {
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) throw new AgreementError("Cliente não encontrado", 404);
  if (processId) {
    const process = await prisma.process.findFirst({
      where: { id: processId, clientId },
      select: { id: true },
    });
    if (!process)
      throw new AgreementError(
        "O processo selecionado não pertence ao cliente informado",
      );
  }
}

export async function createAgreement(
  input: AgreementCreateInput,
  actorId: number,
): Promise<AgreementDTO> {
  await assertRelations(input.clientId, input.processId);
  const groupId = randomUUID();

  const agreementId = await prisma.$transaction(async (tx) => {
    const agreement = await tx.agreement.create({
      data: {
        clientId: input.clientId,
        processId: input.processId ?? null,
        responsibleId: input.responsibleId ?? null,
        agreementNumber: input.agreementNumber ?? null,
        type: input.type,
        notes: input.notes ?? null,
        createdById: actorId,
      },
    });

    for (let index = 0; index < input.installmentCount; index += 1) {
      const number = index + 1;
      const entry = await tx.financialEntry.create({
        data: {
          type: input.type,
          description: `Acordo ${input.agreementNumber || `#${agreement.id}`} — parcela ${number}/${input.installmentCount}`,
          amount: input.installmentAmount,
          dueDate: installmentDueDate(
            input.firstDueDate,
            index,
            input.frequency,
          ),
          category:
            input.type === "receita" ? "honorarios_contratuais" : "outros",
          notes: input.notes ?? null,
          clientId: input.clientId,
          processId: input.processId ?? null,
          installmentGroupId: groupId,
          installmentNumber: number,
          installmentTotal: input.installmentCount,
          createdById: actorId,
        },
      });
      await tx.agreementInstallment.create({
        data: {
          agreementId: agreement.id,
          financialEntryId: entry.id,
          installmentNumber: number,
        },
      });
    }

    await recordAudit(
      {
        actorId,
        action: "CREATE",
        entityType: "Agreement",
        entityId: agreement.id,
        changes: {
          clientId: input.clientId,
          processId: input.processId ?? null,
          installmentCount: input.installmentCount,
          installmentAmount: input.installmentAmount,
        },
      },
      tx,
    );
    return agreement.id;
  });

  const result = await getAgreement(agreementId);
  if (!result) throw new AgreementError("Acordo não encontrado", 404);
  return result;
}

export async function getAgreement(id: number): Promise<AgreementDTO | null> {
  const agreement = await prisma.agreement.findUnique({
    where: { id },
    include: {
      client: { select: { name: true, company: true } },
      process: { select: { processNumber: true } },
      responsible: { select: { name: true } },
      installments: {
        include: installmentInclude,
        orderBy: { installmentNumber: "asc" },
      },
    },
  });
  if (!agreement) return null;
  return {
    id: agreement.id,
    agreementNumber: agreement.agreementNumber,
    type: agreement.type as "receita" | "despesa",
    notes: agreement.notes,
    clientId: agreement.clientId,
    clientName: agreement.client.name,
    company: agreement.client.company,
    processId: agreement.processId,
    processNumber: agreement.process?.processNumber ?? null,
    responsibleId: agreement.responsibleId,
    responsibleName: agreement.responsible?.name ?? null,
    createdAt: agreement.createdAt.toISOString(),
    updatedAt: agreement.updatedAt.toISOString(),
    installments: agreement.installments.map(toInstallmentDTO),
  };
}

export async function updateAgreement(
  id: number,
  input: AgreementUpdateInput,
  actorId: number,
): Promise<AgreementDTO> {
  const existing = await prisma.agreement.findUnique({ where: { id } });
  if (!existing) throw new AgreementError("Acordo não encontrado", 404);
  await assertRelations(existing.clientId, input.processId);

  await prisma.$transaction(async (tx) => {
    await tx.agreement.update({ where: { id }, data: input });
    if (input.processId !== undefined) {
      await tx.financialEntry.updateMany({
        where: { agreementInstallment: { agreementId: id } },
        data: { processId: input.processId },
      });
    }
    await recordAudit(
      {
        actorId,
        action: "UPDATE",
        entityType: "Agreement",
        entityId: id,
        changes: input as Prisma.InputJsonValue,
      },
      tx,
    );
  });

  const result = await getAgreement(id);
  if (!result) throw new AgreementError("Acordo não encontrado", 404);
  return result;
}

export async function updateAgreementInstallment(
  agreementId: number,
  installmentId: number,
  input: AgreementInstallmentUpdateInput,
  actorId: number,
): Promise<AgreementInstallmentDTO> {
  const row = await prisma.agreementInstallment.findFirst({
    where: { id: installmentId, agreementId },
    include: installmentInclude,
  });
  if (!row) throw new AgreementError("Parcela não encontrada", 404);

  const data: Prisma.FinancialEntryUpdateInput = {};
  if (input.amount !== undefined) data.amount = input.amount;
  if (input.dueDate !== undefined)
    data.dueDate = parseBrazilDate(input.dueDate);
  if (input.paid === true) {
    data.paidAt = parseBrazilDate(input.paidAt!);
    data.paidAmount = input.paidAmount ?? row.financialEntry.amount;
    data.canceledAt = null;
  }
  if (input.paid === false) {
    data.paidAt = null;
    data.paidAmount = null;
  }
  if (input.canceled === true) {
    data.canceledAt = new Date();
    data.paidAt = null;
    data.paidAmount = null;
  }
  if (input.canceled === false) data.canceledAt = null;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.financialEntry.update({
      where: { id: row.financialEntryId },
      data,
    });
    await recordAudit(
      {
        actorId,
        action: input.paid ? "PAY" : input.canceled ? "CANCEL" : "UPDATE",
        entityType: "AgreementInstallment",
        entityId: installmentId,
        changes: input as Prisma.InputJsonValue,
      },
      tx,
    );
    return tx.agreementInstallment.findUniqueOrThrow({
      where: { id: installmentId },
      include: installmentInclude,
    });
  });
  return toInstallmentDTO(updated);
}

export async function deleteAgreement(
  id: number,
  actorId: number,
): Promise<void> {
  const agreement = await prisma.agreement.findUnique({
    where: { id },
    include: { installments: { select: { financialEntryId: true } } },
  });
  if (!agreement) throw new AgreementError("Acordo não encontrado", 404);
  const entryIds = agreement.installments.map((item) => item.financialEntryId);

  await prisma.$transaction(async (tx) => {
    await recordAudit(
      {
        actorId,
        action: "DELETE",
        entityType: "Agreement",
        entityId: id,
        changes: { entryIds },
      },
      tx,
    );
    await tx.agreementInstallment.deleteMany({ where: { agreementId: id } });
    await tx.financialEntry.deleteMany({ where: { id: { in: entryIds } } });
    await tx.agreement.delete({ where: { id } });
  });
}
