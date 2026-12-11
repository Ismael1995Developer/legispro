/**
 * Título com liquidações ativas: baixa, desfazer baixa e cancelamento passam
 * pelo fluxo de liquidação/estorno — nunca pelo PATCH direto (Financeiro ou
 * parcela de Acordo), senão o cache `paidAt`/`paidAmount` diverge das
 * liquidações.
 */
import type { Prisma } from "@prisma/client";

export const SETTLEMENT_LOCK_MESSAGE =
  "Este lançamento tem liquidações registradas. Use “Liquidar” para novos recebimentos/pagamentos ou estorne a liquidação antes de desfazer a baixa ou cancelar.";

export const SETTLEMENT_HISTORY_MESSAGE =
  "Este lançamento tem histórico de liquidações (mesmo estornadas) — use “Cancelar” para preservar o histórico, em vez de excluir.";

export async function hasActiveSettlements(
  db: Pick<Prisma.TransactionClient, "financialSettlement">,
  entryId: number,
  tenantId: string,
): Promise<boolean> {
  // Acompanhante (juros, multa…) segue a liquidação que o gerou: só sai
  // pelo estorno dela.
  const count = await db.financialSettlement.count({
    where: {
      tenantId,
      reversedAt: null,
      OR: [{ financialEntryId: entryId }, { companionEntryId: entryId }],
    },
  });
  return count > 0;
}

/** O pedido mexe na baixa ou no cancelamento? */
export function touchesPaymentState(input: {
  paid?: boolean;
  paidAt?: string | null;
  paidAmount?: number | null;
  canceled?: boolean;
}): boolean {
  return (
    input.paid !== undefined ||
    input.paidAt !== undefined ||
    input.paidAmount !== undefined ||
    input.canceled === true
  );
}
