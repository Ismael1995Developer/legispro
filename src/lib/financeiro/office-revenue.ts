/**
 * Receita REAL do escritório para um FinancialEntry (type="receita").
 *
 * Lançamento comum (sem vínculo com acordo): a receita do escritório é o
 * próprio `amount` — comportamento de sempre.
 *
 * Parcela de ACORDO com repasse ao cliente (ver Acordos — feeAmount /
 * succumbencyFeeAmount): `amount` é o valor BRUTO da parcela (o que
 * efetivamente transita), não a receita do escritório. A receita real é
 * só honorários contratuais + honorários sucumbenciais; o restante é
 * repassado ao cliente (ClientCaseReceipt) e NUNCA deve ser somado aqui —
 * é exatamente esse o bug que este módulo corrige nos agregados do
 * Financeiro geral, do Dashboard e da ficha do cliente.
 */

import type { Prisma } from "@prisma/client";
import { decimalToNumber } from "@/lib/money";

export interface RevenueEntryLike {
  amount: Prisma.Decimal;
  agreementInstallment: {
    feeAmount: Prisma.Decimal;
    succumbencyFeeAmount: Prisma.Decimal;
  } | null;
}

/** Inclui/select mínimo necessário para calcular a receita real de um
 * FinancialEntry — reutilizar em toda query que soma "receita". */
export const officeRevenueRelation = {
  agreementInstallment: {
    select: { feeAmount: true, succumbencyFeeAmount: true },
  },
} satisfies Prisma.FinancialEntrySelect;

export function officeRevenueAmount(entry: RevenueEntryLike): number {
  if (entry.agreementInstallment) {
    return (
      decimalToNumber(entry.agreementInstallment.feeAmount) +
      decimalToNumber(entry.agreementInstallment.succumbencyFeeAmount)
    );
  }
  return decimalToNumber(entry.amount);
}

/** Mesma regra aplicada ao valor já recebido (`paidAmount`). Para parcelas de
 * acordo, a composição honorários/sucumbência é a definida no cadastro —
 * não é recalculada proporcionalmente se o valor pago divergir do previsto
 * (limitação documentada: um recebimento parcial não redistribui
 * honorários automaticamente; ajustar manualmente feeAmount/succumbencyFeeAmount
 * quando isso importar). */
export function officeRevenuePaidAmount(
  entry: RevenueEntryLike & { paidAmount: Prisma.Decimal | null },
): number {
  if (entry.agreementInstallment) return officeRevenueAmount(entry);
  return entry.paidAmount != null
    ? decimalToNumber(entry.paidAmount)
    : decimalToNumber(entry.amount);
}
