/**
 * Baixa antiga (paidAt/paidAmount sem liquidação) → liquidação `pagamento`
 * equivalente. Usado pelo serviço (na primeira escrita do título) e pelo
 * backfill em lote; não importa o cliente Prisma global.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";

export const LEGACY_SETTLEMENT_NOTE = "Baixa registrada antes das liquidações";

type Db = Prisma.TransactionClient | PrismaClient;

export interface LegacyPaidEntry {
  id: number;
  tenantId: string | null;
  paidAt: Date | null;
  paidAmount: Prisma.Decimal | number | null;
  amount: Prisma.Decimal | number;
  paymentMethod: string | null;
}

/** Valor da liquidação equivalente: `paidAmount` nulo com `paidAt` = integral. */
export function legacyPaidValue(entry: LegacyPaidEntry): number {
  return (
    decimalToNumberOrNull(entry.paidAmount) ?? decimalToNumber(entry.amount)
  );
}

/** Idempotente: só cria se o título está pago e não tem nenhuma liquidação. */
export async function ensureLegacySettlement(
  db: Db,
  entry: LegacyPaidEntry,
  actorId: number | null,
): Promise<boolean> {
  if (!entry.paidAt || !entry.tenantId) return false;
  const existing = await db.financialSettlement.count({
    where: { financialEntryId: entry.id },
  });
  if (existing > 0) return false;
  await db.financialSettlement.create({
    data: {
      tenantId: entry.tenantId,
      financialEntryId: entry.id,
      kind: "pagamento",
      amount: legacyPaidValue(entry),
      settledAt: entry.paidAt,
      paymentMethod: entry.paymentMethod,
      notes: LEGACY_SETTLEMENT_NOTE,
      createdById: actorId,
    },
  });
  return true;
}
