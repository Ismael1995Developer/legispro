/**
 * Status derivado de um prazo (Deadline) — função pura, sem banco.
 * O status NÃO é persistido; é calculado a partir de `dueDate`/`completedAt`,
 * evitando jobs de atualização. Usado na serialização do repositório e testado.
 */

export type DeadlineStatus =
  | "concluido"
  | "vencido"
  | "urgente"
  | "proximo"
  | "no_prazo";

/** Diferença em dias inteiros (to - from), comparando apenas a data (sem hora). */
function daysUntil(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / 86_400_000);
}

/**
 * Calcula o status de um prazo:
 * - `concluido` se houver `completedAt`;
 * - `vencido` se a data já passou;
 * - `urgente` se faltam ≤ 2 dias;
 * - `proximo` se faltam ≤ 7 dias;
 * - `no_prazo` caso contrário.
 */
export function computeDeadlineStatus(
  dueDate: Date | string,
  completedAt?: Date | string | null,
  now: Date = new Date(),
): DeadlineStatus {
  if (completedAt) return "concluido";
  const days = daysUntil(now, new Date(dueDate));
  if (days < 0) return "vencido";
  if (days <= 2) return "urgente";
  if (days <= 7) return "proximo";
  return "no_prazo";
}
