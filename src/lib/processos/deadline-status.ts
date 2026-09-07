/**
 * Status derivado de um prazo (Deadline) — função pura, sem banco.
 * O status NÃO é persistido; é calculado a partir de `dueDate`/`completedAt`,
 * evitando jobs de atualização. Usado na serialização do repositório e testado.
 */

import { dateKeyInSaoPaulo } from "@/lib/dashboard/date";

export type DeadlineStatus =
  | "concluido"
  | "vencido"
  | "urgente"
  | "proximo"
  | "no_prazo";

/**
 * Diferença em dias inteiros (to - from), comparando a data CIVIL em
 * América/São_Paulo — nunca os getters locais do processo Node (BUG-005):
 * num container sem `TZ` configurado (padrão UTC), `from.getDate()` refletia
 * o dia em UTC, que pode ser o dia anterior ao de São Paulo perto da meia-
 * -noite, classificando o prazo como vencido/urgente cedo demais.
 */
function daysUntil(from: Date, to: Date): number {
  const [ay, am, ad] = dateKeyInSaoPaulo(from).split("-").map(Number);
  const [by, bm, bd] = dateKeyInSaoPaulo(to).split("-").map(Number);
  const a = Date.UTC(ay, am - 1, ad);
  const b = Date.UTC(by, bm - 1, bd);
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
