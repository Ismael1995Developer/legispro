/**
 * Backfill das liquidações: cada título pago sem liquidação ganha UMA
 * liquidação `pagamento` com o mesmo valor e data da baixa. Não altera o
 * lançamento (amount, paidAt e paidAmount ficam como estão) — só cria a linha
 * de histórico. Idempotente: rodar de novo não duplica.
 *
 * `checkSettlementCache` confere, por título, se o cache bate com a soma das
 * liquidações ativas — rode antes e depois e compare.
 */
import type { PrismaClient } from "@prisma/client";
import { decimalToNumber } from "@/lib/money";
import { toCents } from "./overview";
import { ensureLegacySettlement, legacyPaidValue } from "./settlement-legacy";

const pendingWhere = (tenantId: string) => ({
  tenantId,
  paidAt: { not: null },
  settlements: { none: {} },
});

export interface BackfillPreview {
  pending: number;
  pendingCents: number;
}

export async function previewLegacyBackfill(
  db: PrismaClient,
  tenantId: string,
): Promise<BackfillPreview> {
  const rows = await db.financialEntry.findMany({
    where: pendingWhere(tenantId),
    select: {
      id: true,
      tenantId: true,
      paidAt: true,
      paidAmount: true,
      amount: true,
      paymentMethod: true,
    },
  });
  return {
    pending: rows.length,
    pendingCents: rows.reduce(
      (sum, row) => sum + toCents(legacyPaidValue(row)),
      0,
    ),
  };
}

/** Cria as liquidações em lotes; cada título numa transação curta com lock. */
export async function applyLegacyBackfill(
  db: PrismaClient,
  tenantId: string,
  batchSize = 200,
): Promise<{ created: number }> {
  let created = 0;
  let cursor = 0;
  for (;;) {
    const ids = await db.financialEntry.findMany({
      where: { ...pendingWhere(tenantId), id: { gt: cursor } },
      select: { id: true },
      orderBy: { id: "asc" },
      take: batchSize,
    });
    if (!ids.length) break;
    for (const { id } of ids) {
      cursor = id;
      const made = await db.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT id FROM "FinancialEntry"
          WHERE id = ${id} AND "tenantId" = ${tenantId}
          FOR UPDATE`;
        const entry = await tx.financialEntry.findFirst({
          where: { id, tenantId },
          select: {
            id: true,
            tenantId: true,
            paidAt: true,
            paidAmount: true,
            amount: true,
            paymentMethod: true,
          },
        });
        return entry ? ensureLegacySettlement(tx, entry, null) : false;
      });
      if (made) created += 1;
    }
  }
  return { created };
}

export interface CacheCheck {
  checked: number;
  /** Ids (só ids) cujo cache diverge da soma das liquidações ativas. */
  divergent: number[];
}

/** Títulos com liquidação: paidAmount efetivo == soma dos `pagamento` ativos. */
export async function checkSettlementCache(
  db: PrismaClient,
  tenantId: string,
): Promise<CacheCheck> {
  const entries = await db.financialEntry.findMany({
    where: { tenantId, settlements: { some: {} } },
    select: {
      id: true,
      paidAt: true,
      paidAmount: true,
      amount: true,
      settlements: {
        where: { reversedAt: null, kind: "pagamento" },
        select: { amount: true },
      },
    },
  });
  const divergent: number[] = [];
  for (const entry of entries) {
    const settled = entry.settlements.reduce(
      (sum, s) => sum + toCents(decimalToNumber(s.amount)),
      0,
    );
    const cached = entry.paidAt
      ? toCents(
          entry.paidAmount === null
            ? decimalToNumber(entry.amount)
            : decimalToNumber(entry.paidAmount),
        )
      : 0;
    if (settled !== cached) divergent.push(entry.id);
  }
  return { checked: entries.length, divergent };
}
