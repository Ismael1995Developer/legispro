/**
 * Liquidações: serviço com transação. Regras em settlement-rules.ts.
 *
 * Garantias:
 * - toda escrita trava o título (`SELECT … FOR UPDATE`) e recalcula o cache
 *   (`paidAt`/`paidAmount`/`amount`) na MESMA transação — duas liquidações
 *   simultâneas nunca passam do saldo;
 * - `requestKey` obrigatória: duplo clique e reenvio devolvem a mesma
 *   liquidação (UNIQUE no banco decide a corrida);
 * - título com baixa antiga (sem liquidação) ganha, na primeira escrita, uma
 *   liquidação `pagamento` equivalente — o histórico não muda de valor;
 * - os efeitos de parcela de acordo (repasse ao cliente, parceiros,
 *   encerramento do processo) são os mesmos da edição
 *   (`applyEntryWriteEffects`);
 * - auditoria obrigatória em liquidação e estorno.
 */
import type { FinancialSettlement, Prisma } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { dateOnlyKey } from "@/lib/datas";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { isRequestKeyConflict } from "@/lib/request-key";
import { parseBrazilDate } from "@/lib/acordos/status";
import {
  FinanceError,
  applyEntryWriteEffects,
  getEntry,
} from "./finance-repository";
import { toCents } from "./overview";
import { ensureLegacySettlement } from "./settlement-legacy";
import {
  SETTLEMENT_KIND_LABELS,
  SettlementRuleError,
  planReversal,
  planSettlement,
  settlementCache,
  type ActiveSettlement,
  type CreateSettlementInput,
  type SettlementKind,
} from "./settlement-rules";
import type { EntryDTO } from "./types";

export interface SettlementDTO {
  id: number;
  financialEntryId: number;
  kind: SettlementKind;
  kindLabel: string;
  amount: number;
  settledAt: string;
  paymentMethod: string | null;
  accountId: number | null;
  receiptReference: string | null;
  notes: string | null;
  companionEntryId: number | null;
  reversedAt: string | null;
  reverseReason: string | null;
  createdAt: string;
}

export interface SettlementResult {
  settlement: SettlementDTO;
  entry: EntryDTO;
}

function toDTO(s: FinancialSettlement): SettlementDTO {
  const kind = s.kind as SettlementKind;
  return {
    id: s.id,
    financialEntryId: s.financialEntryId,
    kind,
    kindLabel: SETTLEMENT_KIND_LABELS[kind] ?? s.kind,
    amount: decimalToNumber(s.amount),
    settledAt: dateOnlyKey(s.settledAt) ?? "",
    paymentMethod: s.paymentMethod,
    accountId: s.accountId,
    receiptReference: s.receiptReference,
    notes: s.notes,
    companionEntryId: s.companionEntryId,
    reversedAt: s.reversedAt?.toISOString() ?? null,
    reverseReason: s.reverseReason,
    createdAt: s.createdAt.toISOString(),
  };
}

const lockedEntryInclude = {
  agreementInstallment: {
    select: {
      id: true,
      feeAmount: true,
      agreement: {
        select: { clientId: true, processId: true, direction: true },
      },
    },
  },
} satisfies Prisma.FinancialEntryInclude;

async function lockEntry(
  tx: Prisma.TransactionClient,
  entryId: number,
  tenantId: string,
) {
  // Trava a linha até o fim da transação; filtro por tenant no próprio lock.
  const locked = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM "FinancialEntry"
    WHERE id = ${entryId} AND "tenantId" = ${tenantId}
    FOR UPDATE`;
  if (!locked.length) throw new FinanceError("Lançamento não encontrado", 404);
  const entry = await tx.financialEntry.findFirst({
    where: { id: entryId, tenantId },
    include: lockedEntryInclude,
  });
  if (!entry) throw new FinanceError("Lançamento não encontrado", 404);
  return entry;
}

type LockedEntry = Awaited<ReturnType<typeof lockEntry>>;

async function activeSettlements(
  tx: Prisma.TransactionClient,
  entryId: number,
): Promise<ActiveSettlement[]> {
  const rows = await tx.financialSettlement.findMany({
    where: { financialEntryId: entryId, reversedAt: null },
    select: { kind: true, amount: true, settledAt: true },
  });
  return rows.map((r) => ({
    kind: r.kind as SettlementKind,
    amountCents: toCents(decimalToNumber(r.amount)),
    settledAt: dateOnlyKey(r.settledAt) ?? "",
  }));
}

/** Recalcula e grava o cache do título; devolve o título atualizado. */
async function writeCache(
  tx: Prisma.TransactionClient,
  entry: LockedEntry,
  amountCents: number,
  originalAmountCents: number | null,
  extra: Prisma.FinancialEntryUncheckedUpdateInput = {},
) {
  const cache = settlementCache(await activeSettlements(tx, entry.id));
  return tx.financialEntry.update({
    where: { id: entry.id },
    data: {
      amount: amountCents / 100,
      originalAmount:
        originalAmountCents === null ? null : originalAmountCents / 100,
      paidAmount: cache.paidCents === null ? null : cache.paidCents / 100,
      paidAt: cache.paidAt ? parseBrazilDate(cache.paidAt) : null,
      ...extra,
    },
  });
}

function isFullyPaid(e: {
  paidAt: Date | null;
  paidAmount: Prisma.Decimal | number | null;
  amount: Prisma.Decimal | number;
}): boolean {
  if (!e.paidAt) return false;
  const paid = decimalToNumberOrNull(e.paidAmount);
  return paid === null || paid >= decimalToNumber(e.amount) - 0.005;
}

function ruleError(error: unknown): never {
  if (error instanceof SettlementRuleError)
    throw new FinanceError(error.message, 409);
  throw error;
}

async function replay(
  requestKey: string,
  tenantId: string,
): Promise<SettlementResult | null> {
  const found = await prisma.financialSettlement.findFirst({
    where: { tenantId, requestKey },
  });
  if (!found) return null;
  const detail = await getEntry(found.financialEntryId, tenantId);
  if (!detail) return null;
  return { settlement: toDTO(found), entry: detail.entry };
}

export async function listSettlements(
  entryId: number,
  tenantId: string,
): Promise<SettlementDTO[]> {
  const entry = await prisma.financialEntry.findFirst({
    where: { id: entryId, tenantId },
    select: { id: true },
  });
  if (!entry) throw new FinanceError("Lançamento não encontrado", 404);
  const rows = await prisma.financialSettlement.findMany({
    where: { financialEntryId: entryId, tenantId },
    orderBy: [{ settledAt: "asc" }, { id: "asc" }],
  });
  return rows.map(toDTO);
}

export async function createSettlement(
  entryId: number,
  tenantId: string,
  input: CreateSettlementInput,
  actorId: number,
): Promise<SettlementResult> {
  const requestKey = input.requestKey!;
  const previous = await replay(requestKey, tenantId);
  if (previous) {
    if (previous.settlement.financialEntryId !== entryId)
      throw new FinanceError(
        "Chave da requisição já usada em outro lançamento.",
        409,
      );
    return previous;
  }

  if (input.accountId) {
    const account = await prisma.financialAccount.findFirst({
      where: { id: input.accountId, tenantId, active: true },
      select: { id: true },
    });
    if (!account) throw new FinanceError("Conta não encontrada", 404);
  }

  try {
    const settlementId = await prisma.$transaction(async (tx) => {
      const entry = await lockEntry(tx, entryId, tenantId);
      await ensureLegacySettlement(tx, entry, actorId);
      const active = await activeSettlements(tx, entry.id);
      const amountCents = toCents(input.amount);
      const plan = (() => {
        try {
          return planSettlement(
            {
              type: entry.type as "receita" | "despesa",
              amountCents: toCents(decimalToNumber(entry.amount)),
              originalAmountCents:
                entry.originalAmount === null
                  ? null
                  : toCents(decimalToNumber(entry.originalAmount)),
              canceled: entry.canceledAt !== null,
              isAgreementInstallment: entry.agreementInstallment !== null,
            },
            active,
            { kind: input.kind, amountCents },
          );
        } catch (error) {
          ruleError(error);
        }
      })();

      const settledAt = parseBrazilDate(input.settledAt);
      let companionEntryId: number | null = null;
      if (plan.companion) {
        const companion = await tx.financialEntry.create({
          data: {
            tenantId,
            type: plan.companion.type,
            nature: plan.companion.nature,
            description:
              `${SETTLEMENT_KIND_LABELS[input.kind]} — ${entry.description}`.slice(
                0,
                255,
              ),
            amount: amountCents / 100,
            dueDate: settledAt,
            paidAt: settledAt,
            paidAmount: amountCents / 100,
            paymentMethod: input.paymentMethod ?? null,
            clientId: entry.clientId,
            processId: entry.processId,
            competenceMonth: entry.competenceMonth,
            notes: `Gerado pela liquidação do lançamento #${entry.id}.`,
          },
        });
        companionEntryId = companion.id;
      }

      const settlement = await tx.financialSettlement.create({
        data: {
          tenantId,
          financialEntryId: entry.id,
          kind: input.kind,
          amount: amountCents / 100,
          settledAt,
          paymentMethod: input.paymentMethod ?? null,
          accountId: input.accountId ?? null,
          receiptReference: input.receiptReference ?? null,
          notes: input.notes ?? null,
          companionEntryId,
          requestKey,
          createdById: actorId,
        },
      });

      const updated = await writeCache(
        tx,
        entry,
        plan.amountCents,
        plan.originalAmountCents,
        input.kind === "pagamento" && input.paymentMethod
          ? { paymentMethod: input.paymentMethod }
          : {},
      );

      await applyEntryWriteEffects(tx, tenantId, entry, updated, {
        touchesInstallment: true,
        becamePaid: !isFullyPaid(entry) && isFullyPaid(updated),
        actorId,
      });

      await recordAudit(
        {
          actorId,
          tenantId,
          action: "SETTLE",
          entityType: "FinancialEntry",
          entityId: entry.id,
          changes: {
            settlementId: settlement.id,
            kind: input.kind,
            amount: amountCents / 100,
            settledAt: input.settledAt,
            companionEntryId,
            before: {
              amount: decimalToNumber(entry.amount),
              paidAmount: decimalToNumberOrNull(entry.paidAmount),
              paidAt: entry.paidAt?.toISOString() ?? null,
            },
            after: {
              amount: decimalToNumber(updated.amount),
              paidAmount: decimalToNumberOrNull(updated.paidAmount),
              paidAt: updated.paidAt?.toISOString() ?? null,
            },
          } as Prisma.InputJsonValue,
        },
        tx,
      );
      return settlement.id;
    });

    const created = await prisma.financialSettlement.findFirst({
      where: { id: settlementId, tenantId },
    });
    const detail = await getEntry(entryId, tenantId);
    if (!created || !detail)
      throw new FinanceError("Lançamento não encontrado", 404);
    return { settlement: toDTO(created), entry: detail.entry };
  } catch (error) {
    if (isRequestKeyConflict(error)) {
      const winner = await replay(requestKey, tenantId);
      if (winner) return winner;
    }
    throw error;
  }
}

export async function reverseSettlement(
  settlementId: number,
  tenantId: string,
  reason: string,
  actorId: number,
): Promise<SettlementResult> {
  const target = await prisma.financialSettlement.findFirst({
    where: { id: settlementId, tenantId },
    select: { financialEntryId: true },
  });
  if (!target) throw new FinanceError("Liquidação não encontrada", 404);

  await prisma.$transaction(async (tx) => {
    const entry = await lockEntry(tx, target.financialEntryId, tenantId);
    // Relê sob o lock: outro estorno simultâneo já pode ter passado.
    const settlement = await tx.financialSettlement.findFirst({
      where: { id: settlementId, tenantId },
    });
    if (!settlement) throw new FinanceError("Liquidação não encontrada", 404);
    if (settlement.reversedAt)
      throw new FinanceError("Esta liquidação já foi estornada.", 409);
    if (entry.canceledAt)
      throw new FinanceError("Reabra o lançamento antes de estornar.", 409);

    const kind = settlement.kind as SettlementKind;
    const plan = planReversal(
      {
        amountCents: toCents(decimalToNumber(entry.amount)),
        originalAmountCents:
          entry.originalAmount === null
            ? null
            : toCents(decimalToNumber(entry.originalAmount)),
      },
      { kind, amountCents: toCents(decimalToNumber(settlement.amount)) },
    );

    const now = new Date();
    await tx.financialSettlement.update({
      where: { id: settlement.id },
      data: { reversedAt: now, reversedById: actorId, reverseReason: reason },
    });
    if (plan.cancelCompanion && settlement.companionEntryId) {
      const companion = await tx.financialEntry.findFirst({
        where: { id: settlement.companionEntryId, tenantId },
      });
      if (companion && !companion.canceledAt) {
        await tx.financialEntry.update({
          where: { id: companion.id },
          data: {
            canceledAt: now,
            canceledById: actorId,
            cancelReason:
              `Estorno da liquidação #${settlement.id}: ${reason}`.slice(
                0,
                500,
              ),
            canceledPaidAt: companion.paidAt,
            canceledPaidAmount: companion.paidAt
              ? (companion.paidAmount ?? companion.amount)
              : null,
            paidAt: null,
            paidAmount: null,
          },
        });
      }
    }

    const updated = await writeCache(
      tx,
      entry,
      plan.amountCents,
      plan.originalAmountCents,
    );
    await applyEntryWriteEffects(tx, tenantId, entry, updated, {
      touchesInstallment: true,
      becamePaid: false,
      actorId,
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "SETTLE_REVERSE",
        entityType: "FinancialEntry",
        entityId: entry.id,
        changes: {
          settlementId: settlement.id,
          kind,
          amount: decimalToNumber(settlement.amount),
          reason,
          before: {
            amount: decimalToNumber(entry.amount),
            paidAmount: decimalToNumberOrNull(entry.paidAmount),
            paidAt: entry.paidAt?.toISOString() ?? null,
          },
          after: {
            amount: decimalToNumber(updated.amount),
            paidAmount: decimalToNumberOrNull(updated.paidAmount),
            paidAt: updated.paidAt?.toISOString() ?? null,
          },
        } as Prisma.InputJsonValue,
      },
      tx,
    );
  });

  const reversed = await prisma.financialSettlement.findFirst({
    where: { id: settlementId, tenantId },
  });
  const detail = await getEntry(target.financialEntryId, tenantId);
  if (!reversed || !detail)
    throw new FinanceError("Lançamento não encontrado", 404);
  return { settlement: toDTO(reversed), entry: detail.entry };
}
