import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  dateKeyInSaoPaulo,
  saoPauloDateRange,
  startOfSaoPauloDate,
} from "@/lib/dashboard/date";
import { recordAudit } from "@/lib/audit";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import {
  CLIENT_CASE_RECEIPT_SOURCE,
  syncClientCaseReceipt,
} from "@/lib/financeiro/client-case-receipt";
import { generateAgreementNumber } from "./number";
import { computeAgreementStatus, parseBrazilDate } from "./status";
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
const AGREEMENT_NUMBER_MAX_ATTEMPTS = 6;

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
  const amount = decimalToNumber(entry.amount);
  const feeAmount = decimalToNumber(row.feeAmount);
  const succumbencyFeeAmount = decimalToNumber(row.succumbencyFeeAmount);
  return {
    id: row.id,
    agreementId: row.agreementId,
    financialEntryId: row.financialEntryId,
    installmentNumber: row.installmentNumber,
    installmentTotal: entry.installmentTotal,
    amount,
    baseAmount: decimalToNumber(row.baseAmount),
    adjustmentAmount: decimalToNumber(row.adjustmentAmount),
    discountAmount: decimalToNumber(row.discountAmount),
    isCustomized: row.isCustomized,
    customNote: row.customNote,
    feeAmount,
    succumbencyFeeAmount,
    clientAmount: Math.max(0, amount - feeAmount - succumbencyFeeAmount),
    dueDate: entry.dueDate.toISOString(),
    paidAt: entry.paidAt?.toISOString() ?? null,
    paidAmount: decimalToNumberOrNull(entry.paidAmount),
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
  if (filters.processId) agreement.processId = filters.processId;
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
  switch (filters.sort) {
    case "amount":
      return [{ financialEntry: { amount: direction } }];
    case "client":
      return [{ agreement: { client: { name: direction } } }];
    case "installmentNumber":
      return [{ installmentNumber: direction }];
    case "createdAt":
      return [{ agreement: { createdAt: direction } }];
    case "agreementNumber":
      return [{ agreement: { agreementNumber: direction } }];
    case "dueDate":
    default:
      return [{ financialEntry: { dueDate: direction } }];
  }
}

/** Intervalo [gte, lt) do período global dos indicadores, em São Paulo.
 * Sem mês nem ano informados -> mês atual. Ano sem mês -> ano inteiro. */
function resolvePeriodRange(filters: AgreementFilters): {
  gte: Date;
  lt: Date;
  month: number | null;
  year: number;
} {
  const [currentYear, currentMonth] = dateKeyInSaoPaulo()
    .split("-")
    .map(Number);
  const year = filters.periodYear ?? currentYear;
  const pad = (value: number) => String(value).padStart(2, "0");

  if (filters.periodMonth || !filters.periodYear) {
    const month = filters.periodMonth ?? currentMonth;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    return {
      gte: startOfSaoPauloDate(`${year}-${pad(month)}-01`),
      lt: startOfSaoPauloDate(`${nextYear}-${pad(nextMonth)}-01`),
      month,
      year,
    };
  }

  // Ano inteiro: periodYear informado explicitamente sem periodMonth.
  return {
    gte: startOfSaoPauloDate(`${year}-01-01`),
    lt: startOfSaoPauloDate(`${year + 1}-01-01`),
    month: null,
    year,
  };
}

/** Escopo dos indicadores: mesma entidade (cliente/processo) da tabela, mas
 * SEMPRE recortado pelo período global — nunca pelos filtros de vencimento,
 * status, responsável ou busca da tabela (o seletor de período é a única
 * fonte de verdade dos 4 cards). */
function buildTotalsWhere(
  filters: AgreementFilters,
  range: { gte: Date; lt: Date },
): Prisma.AgreementInstallmentWhereInput {
  const agreement: Prisma.AgreementWhereInput = {};
  if (filters.clientId) agreement.clientId = filters.clientId;
  if (filters.processId) agreement.processId = filters.processId;
  return {
    agreement,
    financialEntry: { dueDate: { gte: range.gte, lt: range.lt } },
  };
}

export async function listAgreements(
  filters: AgreementFilters,
): Promise<AgreementListResult> {
  const where = buildInstallmentWhere(filters);
  const shouldSortStatus = filters.sort === "status";
  const period = resolvePeriodRange(filters);
  const totalsWhere = buildTotalsWhere(filters, period);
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
      where: totalsWhere,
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
    const amount = decimalToNumber(entry.amount);
    const paidAmount = decimalToNumberOrNull(entry.paidAmount) ?? amount;
    if (status !== "cancelado") totals.previsto += amount;
    if (status === "pago") totals.pago += paidAmount;
    if (status === "previsto" || status === "pendente")
      totals.pendente += amount;
    if (status === "atrasado") totals.atrasado += amount;
  }

  return {
    rows: rows.map(toListRow),
    totals,
    total,
    page: filters.page,
    pageSize: PAGE_SIZE,
    period: { month: period.month, year: period.year },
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

function isAgreementNumberCollision(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray((error.meta as { target?: unknown })?.target) &&
    ((error.meta as { target?: string[] }).target ?? []).includes(
      "agreementNumber",
    )
  );
}

/** Cria o registro do acordo com número único gerado no backend, com retry
 * em colisão. Cada tentativa é sua própria operação (não dentro de uma
 * transação já aberta) para não "envenenar" uma transação em andamento
 * quando o Postgres rejeita a violação de unicidade. */
async function createAgreementWithUniqueNumber(
  data: Omit<Prisma.AgreementUncheckedCreateInput, "agreementNumber">,
) {
  for (let attempt = 0; attempt < AGREEMENT_NUMBER_MAX_ATTEMPTS; attempt += 1) {
    const agreementNumber = generateAgreementNumber();
    try {
      return await prisma.agreement.create({
        data: { ...data, agreementNumber },
      });
    } catch (error) {
      if (isAgreementNumberCollision(error)) continue;
      throw error;
    }
  }
  throw new AgreementError(
    "Não foi possível gerar um número de acordo único. Tente novamente.",
    500,
  );
}

export async function createAgreement(
  input: AgreementCreateInput,
  actorId: number,
): Promise<AgreementDTO> {
  await assertRelations(input.clientId, input.processId);
  const groupId = randomUUID();

  // Todo acordo novo nasce como receita — regra de negócio aplicada aqui,
  // não apenas escondida no formulário.
  const agreement = await createAgreementWithUniqueNumber({
    clientId: input.clientId,
    processId: input.processId ?? null,
    responsibleId: input.responsibleId ?? null,
    type: "receita",
    notes: input.notes ?? null,
    createdById: actorId,
  });

  try {
    await prisma.$transaction(async (tx) => {
      const total = input.installments.length;
      let number = 0;
      for (const item of input.installments) {
        number += 1;
        const finalAmount =
          item.baseAmount + item.adjustmentAmount - item.discountAmount;
        // Sem honorários informados: preserva a regra vigente até aqui
        // (acordo é 100% honorário do escritório, nada repassado ao cliente).
        const feeAmount = item.feeAmount ?? finalAmount;
        const succumbencyFeeAmount = item.succumbencyFeeAmount ?? 0;
        const clientAmount = Math.max(
          0,
          finalAmount - feeAmount - succumbencyFeeAmount,
        );
        const isCustomized =
          item.adjustmentAmount > 0 ||
          item.discountAmount > 0 ||
          Boolean(item.customNote);
        const description = isCustomized
          ? `Acordo ${agreement.agreementNumber} — parcela ${number}/${total} — ${item.customNote || "personalizada"}`
          : `Acordo ${agreement.agreementNumber} — parcela ${number}/${total}`;

        const entry = await tx.financialEntry.create({
          data: {
            type: "receita",
            description,
            amount: finalAmount,
            dueDate: parseBrazilDate(item.dueDate),
            category:
              succumbencyFeeAmount > 0 && feeAmount === 0
                ? "sucumbenciais"
                : "honorarios_contratuais",
            notes: input.notes ?? null,
            clientId: input.clientId,
            processId: input.processId ?? null,
            installmentGroupId: groupId,
            installmentNumber: number,
            installmentTotal: total,
            createdById: actorId,
          },
        });
        const installment = await tx.agreementInstallment.create({
          data: {
            agreementId: agreement.id,
            financialEntryId: entry.id,
            installmentNumber: number,
            baseAmount: item.baseAmount,
            adjustmentAmount: item.adjustmentAmount,
            discountAmount: item.discountAmount,
            isCustomized,
            customNote: item.customNote ?? null,
            feeAmount,
            succumbencyFeeAmount,
          },
        });
        await syncClientCaseReceipt(tx, {
          sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
          sourceId: installment.id,
          agreementInstallmentId: installment.id,
          clientId: input.clientId,
          processId: input.processId ?? null,
          clientAmount,
          dueDate: entry.dueDate,
          paidAt: null,
          canceledAt: null,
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
            agreementNumber: agreement.agreementNumber,
            installmentCount: total,
          },
        },
        tx,
      );
    });
  } catch (error) {
    // Não deixa órfão um Agreement sem parcelas se a transação falhar.
    await prisma.agreement
      .delete({ where: { id: agreement.id } })
      .catch(() => {});
    throw error;
  }

  const result = await getAgreement(agreement.id);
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

  const changesValueOrDate =
    input.baseAmount !== undefined ||
    input.adjustmentAmount !== undefined ||
    input.discountAmount !== undefined ||
    input.dueDate !== undefined;

  // Parcela já recebida: alteração de valor/vencimento exige confirmação
  // explícita — nunca sobrescrita silenciosa de um recebimento.
  if (
    row.financialEntry.paidAt &&
    changesValueOrDate &&
    !input.confirmPaidEdit
  ) {
    throw new AgreementError(
      "Esta parcela já foi recebida. Confirme explicitamente para alterar valor ou vencimento.",
      409,
    );
  }

  const nextBase = input.baseAmount ?? decimalToNumber(row.baseAmount);
  const nextAdjustment =
    input.adjustmentAmount ?? decimalToNumber(row.adjustmentAmount);
  const nextDiscount =
    input.discountAmount ?? decimalToNumber(row.discountAmount);
  const finalAmount = nextBase + nextAdjustment - nextDiscount;
  const nextFeeAmount = input.feeAmount ?? decimalToNumber(row.feeAmount);
  const nextSuccumbencyFeeAmount =
    input.succumbencyFeeAmount ?? decimalToNumber(row.succumbencyFeeAmount);

  const installmentData: Prisma.AgreementInstallmentUpdateInput = {};
  const entryData: Prisma.FinancialEntryUpdateInput = {};

  if (changesValueOrDate) {
    if (finalAmount <= 0) {
      throw new AgreementError(
        "O valor final da parcela deve ser maior que zero",
      );
    }
    installmentData.baseAmount = nextBase;
    installmentData.adjustmentAmount = nextAdjustment;
    installmentData.discountAmount = nextDiscount;
    installmentData.isCustomized =
      nextAdjustment > 0 ||
      nextDiscount > 0 ||
      Boolean(input.customNote ?? row.customNote);
    entryData.amount = finalAmount;
  }
  // Honorários + honorários sucumbenciais nunca podem ultrapassar o valor
  // final da parcela — validado sempre que algum dos três muda, usando o
  // valor final já resolvido (novo ou existente).
  if (
    input.feeAmount !== undefined ||
    input.succumbencyFeeAmount !== undefined ||
    changesValueOrDate
  ) {
    if (nextFeeAmount + nextSuccumbencyFeeAmount > finalAmount + 0.005) {
      throw new AgreementError(
        "Honorários + honorários sucumbenciais não podem ultrapassar o valor final da parcela",
      );
    }
    installmentData.feeAmount = nextFeeAmount;
    installmentData.succumbencyFeeAmount = nextSuccumbencyFeeAmount;
  }
  if (input.customNote !== undefined) {
    installmentData.customNote = input.customNote;
  }
  if (input.dueDate !== undefined)
    entryData.dueDate = parseBrazilDate(input.dueDate);
  if (input.paid === true) {
    entryData.paidAt = parseBrazilDate(input.paidAt!);
    entryData.paidAmount = input.paidAmount ?? finalAmount;
    entryData.canceledAt = null;
  }
  if (input.paid === false) {
    entryData.paidAt = null;
    entryData.paidAmount = null;
  }
  if (input.canceled === true) {
    entryData.canceledAt = new Date();
    entryData.cancelReason = input.cancelReason ?? null;
    entryData.paidAt = null;
    entryData.paidAmount = null;
  }
  if (input.canceled === false) {
    entryData.canceledAt = null;
    entryData.cancelReason = null;
  }

  const before = {
    baseAmount: decimalToNumber(row.baseAmount),
    adjustmentAmount: decimalToNumber(row.adjustmentAmount),
    discountAmount: decimalToNumber(row.discountAmount),
    amount: decimalToNumber(row.financialEntry.amount),
    dueDate: row.financialEntry.dueDate.toISOString(),
    paidAt: row.financialEntry.paidAt?.toISOString() ?? null,
    canceledAt: row.financialEntry.canceledAt?.toISOString() ?? null,
  };

  const updated = await prisma.$transaction(async (tx) => {
    if (Object.keys(installmentData).length > 0) {
      await tx.agreementInstallment.update({
        where: { id: installmentId },
        data: installmentData,
      });
    }
    if (Object.keys(entryData).length > 0) {
      await tx.financialEntry.update({
        where: { id: row.financialEntryId },
        data: entryData,
      });
    }

    const resolvedDueDate =
      (entryData.dueDate as Date | undefined) ?? row.financialEntry.dueDate;
    const resolvedPaidAt =
      "paidAt" in entryData
        ? (entryData.paidAt as Date | null)
        : row.financialEntry.paidAt;
    const resolvedCanceledAt =
      "canceledAt" in entryData
        ? (entryData.canceledAt as Date | null)
        : row.financialEntry.canceledAt;
    await syncClientCaseReceipt(tx, {
      sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
      sourceId: installmentId,
      agreementInstallmentId: installmentId,
      clientId: row.agreement.clientId,
      processId: row.agreement.processId,
      clientAmount: Math.max(
        0,
        finalAmount - nextFeeAmount - nextSuccumbencyFeeAmount,
      ),
      dueDate: resolvedDueDate,
      paidAt: resolvedPaidAt,
      canceledAt: resolvedCanceledAt,
    });

    await recordAudit(
      {
        actorId,
        action: input.paid ? "PAY" : input.canceled ? "CANCEL" : "UPDATE",
        entityType: "AgreementInstallment",
        entityId: installmentId,
        changes: {
          before,
          requested: input,
        } as Prisma.InputJsonValue,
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
    include: {
      installments: {
        include: { financialEntry: { select: { id: true, paidAt: true } } },
      },
    },
  });
  if (!agreement) throw new AgreementError("Acordo não encontrado", 404);

  // Nunca apaga histórico financeiro que já se concretizou — exclusão total
  // só é permitida quando NENHUMA parcela foi recebida (cadastro por engano).
  // Havendo recebimento, o caminho correto é cancelar (preserva o que foi pago).
  const hasPaidInstallment = agreement.installments.some(
    (item) => item.financialEntry.paidAt,
  );
  if (hasPaidInstallment) {
    throw new AgreementError(
      'Este acordo tem parcelas recebidas — use "Cancelar acordo" para preservar o histórico financeiro, em vez de excluir.',
      409,
    );
  }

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

/** Cancela o acordo sem apagar nada: parcelas futuras/pendentes (ainda não
 * recebidas) são marcadas como canceladas no Financeiro; parcelas já pagas
 * são preservadas intactas. Sempre exige motivo — fica registrado no
 * lançamento (`cancelReason`) e no AuditLog (ator + data). */
export async function cancelAgreement(
  id: number,
  reason: string,
  actorId: number,
): Promise<AgreementDTO> {
  const agreement = await prisma.agreement.findUnique({
    where: { id },
    include: { installments: { include: { financialEntry: true } } },
  });
  if (!agreement) throw new AgreementError("Acordo não encontrado", 404);

  const toCancel = agreement.installments.filter(
    (item) => !item.financialEntry.paidAt && !item.financialEntry.canceledAt,
  );

  await prisma.$transaction(async (tx) => {
    if (toCancel.length > 0) {
      const canceledAt = new Date();
      await tx.financialEntry.updateMany({
        where: { id: { in: toCancel.map((item) => item.financialEntryId) } },
        data: { canceledAt, cancelReason: reason },
      });
      // Espelha o cancelamento no recebimento do cliente (se houver) — nunca
      // deixa um repasse "vivo" para uma parcela cancelada.
      await tx.clientCaseReceipt.updateMany({
        where: {
          sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
          sourceId: { in: toCancel.map((item) => item.id) },
        },
        data: { canceledAt },
      });
    }
    await recordAudit(
      {
        actorId,
        action: "CANCEL",
        entityType: "Agreement",
        entityId: id,
        changes: {
          reason,
          canceledInstallments: toCancel.length,
          preservedPaidInstallments:
            agreement.installments.length - toCancel.length,
        },
      },
      tx,
    );
  });

  const result = await getAgreement(id);
  if (!result) throw new AgreementError("Acordo não encontrado", 404);
  return result;
}
