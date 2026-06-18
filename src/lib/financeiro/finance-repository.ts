/**
 * Repositório do módulo Financeiro — PostgreSQL (Prisma).
 * CRUD de lançamentos (avulsos ou parcelados via título), baixa, listagem
 * paginada + resumo de caixa. Status derivado em `computeEntryStatus`.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { FinancialEntry, Prisma } from "@prisma/client";
import { computeEntryStatus } from "./entry-status";
import { generateInstallments } from "./installments";
import type {
  EntryDetailResult,
  EntryDTO,
  EntryListFilters,
  EntryListResult,
  FinanceSummary,
} from "./types";
import type { EntryCreateInput, EntryUpdateInput } from "./validation";

const PAGE_SIZE = 20;

const relInclude = {
  client: { select: { name: true } },
  process: { select: { processNumber: true } },
} satisfies Prisma.FinancialEntryInclude;

type EntryWithRels = FinancialEntry & {
  client?: { name: string } | null;
  process?: { processNumber: string } | null;
};

function toEntryDTO(e: EntryWithRels, now = new Date()): EntryDTO {
  const { dueDate, paidAt, createdAt, updatedAt, client, process, ...rest } = e;
  return {
    ...rest,
    dueDate: dueDate.toISOString(),
    paidAt: paidAt ? paidAt.toISOString() : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    status: computeEntryStatus(dueDate, paidAt, now),
    clientName: client?.name ?? null,
    processNumber: process?.processNumber ?? null,
  };
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Traduz o status derivado em condições de query (paidAt/dueDate). */
function statusWhere(status?: string): Prisma.FinancialEntryWhereInput {
  if (status === "pago") return { paidAt: { not: null } };
  if (status === "pendente")
    return { paidAt: null, dueDate: { gte: startOfToday() } };
  if (status === "vencido")
    return { paidAt: null, dueDate: { lt: startOfToday() } };
  return {};
}

async function sumAmount(
  where: Prisma.FinancialEntryWhereInput,
): Promise<number> {
  const r = await prisma.financialEntry.aggregate({
    _sum: { amount: true },
    where,
  });
  return r._sum.amount ?? 0;
}

async function computeSummary(clientId?: number): Promise<FinanceSummary> {
  const base: Prisma.FinancialEntryWhereInput = clientId ? { clientId } : {};
  const [recebido, aReceber, pago, aPagar] = await Promise.all([
    sumAmount({ ...base, type: "receita", paidAt: { not: null } }),
    sumAmount({ ...base, type: "receita", paidAt: null }),
    sumAmount({ ...base, type: "despesa", paidAt: { not: null } }),
    sumAmount({ ...base, type: "despesa", paidAt: null }),
  ]);
  return { aReceber, recebido, aPagar, pago, saldo: recebido - pago };
}

export async function listEntries(
  filters: EntryListFilters,
): Promise<EntryListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.FinancialEntryWhereInput = {
    ...statusWhere(filters.status),
  };
  if (filters.type) where.type = filters.type;
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.q) {
    where.OR = [
      { description: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
    ];
  }

  const now = new Date();
  const [total, rows, summary] = await Promise.all([
    prisma.financialEntry.count({ where }),
    prisma.financialEntry.findMany({
      where,
      orderBy: { dueDate: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: relInclude,
    }),
    computeSummary(filters.clientId),
  ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    summary,
    entries: rows.map((r) => toEntryDTO(r, now)),
  };
}

export async function getEntry(id: number): Promise<EntryDetailResult | null> {
  const e = await prisma.financialEntry.findUnique({
    where: { id },
    include: relInclude,
  });
  if (!e) return null;

  const now = new Date();
  const entry = toEntryDTO(e, now);

  if (!e.installmentGroupId) return { entry, title: [entry] };

  const siblings = await prisma.financialEntry.findMany({
    where: { installmentGroupId: e.installmentGroupId },
    orderBy: { installmentNumber: "asc" },
    include: relInclude,
  });
  return { entry, title: siblings.map((s) => toEntryDTO(s, now)) };
}

/** Cria um lançamento avulso ou, se `installmentCount` > 1, um título parcelado. */
export async function createEntries(
  input: EntryCreateInput,
  userId?: number,
): Promise<EntryDTO[]> {
  const count =
    input.installmentCount && input.installmentCount > 1
      ? input.installmentCount
      : 1;

  const base = {
    type: input.type,
    description: input.description,
    category: input.category ?? null,
    paymentMethod: input.paymentMethod ?? null,
    notes: input.notes ?? null,
    clientId: input.clientId ?? null,
    processId: input.processId ?? null,
    createdById: userId ?? null,
  };

  if (count === 1) {
    const e = await prisma.financialEntry.create({
      data: {
        ...base,
        amount: input.amount,
        dueDate: new Date(input.dueDate),
        installmentNumber: 1,
        installmentTotal: 1,
      },
      include: relInclude,
    });
    return [toEntryDTO(e)];
  }

  const groupId = randomUUID();
  const parts = generateInstallments({
    total: input.amount,
    count,
    firstDueDate: new Date(input.dueDate),
  });

  const created = await prisma.$transaction(
    parts.map((p) =>
      prisma.financialEntry.create({
        data: {
          ...base,
          amount: p.amount,
          dueDate: p.dueDate,
          installmentGroupId: groupId,
          installmentNumber: p.number,
          installmentTotal: count,
        },
        include: relInclude,
      }),
    ),
  );
  return created.map((e) => toEntryDTO(e));
}

export async function updateEntry(
  id: number,
  input: EntryUpdateInput,
): Promise<EntryDTO> {
  const data: Prisma.FinancialEntryUncheckedUpdateInput = {};
  if (input.description !== undefined) data.description = input.description;
  if (input.amount !== undefined) data.amount = input.amount;
  if (input.dueDate !== undefined) data.dueDate = new Date(input.dueDate);
  if (input.category !== undefined) data.category = input.category ?? null;
  if (input.notes !== undefined) data.notes = input.notes ?? null;
  if (input.paymentMethod !== undefined)
    data.paymentMethod = input.paymentMethod ?? null;
  if (input.paid !== undefined) {
    data.paidAt = input.paid ? new Date() : null;
  }

  const e = await prisma.financialEntry.update({
    where: { id },
    data,
    include: relInclude,
  });
  return toEntryDTO(e);
}

export async function deleteEntry(id: number): Promise<void> {
  await prisma.financialEntry.delete({ where: { id } });
}

/** Exclui o título inteiro (todas as parcelas do grupo) ou o lançamento avulso. */
export async function deleteTitle(id: number): Promise<void> {
  const e = await prisma.financialEntry.findUnique({
    where: { id },
    select: { installmentGroupId: true },
  });
  if (e?.installmentGroupId) {
    await prisma.financialEntry.deleteMany({
      where: { installmentGroupId: e.installmentGroupId },
    });
  } else {
    await prisma.financialEntry.delete({ where: { id } });
  }
}
