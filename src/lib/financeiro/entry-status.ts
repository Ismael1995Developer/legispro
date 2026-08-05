/**
 * Status derivado de um lançamento financeiro — função pura, sem banco.
 * Não é persistido: calculado a partir de `paidAt`/`dueDate`.
 */

export type EntryStatus = "pago" | "vencido" | "pendente" | "cancelado";

/** Diferença em dias inteiros (to - from), comparando só a data. */
function dayValue(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * - `pago` se houver `paidAt`;
 * - `vencido` se a data de vencimento já passou;
 * - `pendente` caso contrário (vence hoje ou no futuro).
 */
export function computeEntryStatus(
  dueDate: Date | string,
  paidAt?: Date | string | null,
  now: Date = new Date(),
  canceledAt?: Date | string | null,
): EntryStatus {
  if (canceledAt) return "cancelado";
  if (paidAt) return "pago";
  return dayValue(new Date(dueDate)) < dayValue(now) ? "vencido" : "pendente";
}
