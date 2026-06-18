/**
 * Helpers de data puros usados pela agregação do dashboard.
 */

/** Início do dia de hoje (00:00:00) — base para janelas de prazos/agenda. */
export function startOfToday(now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Retorna uma nova data somando `days` dias (aceita negativo). */
export function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

/** Dias inteiros entre `from` e `to` (positivo se `to` é futuro). */
export function daysBetween(from: Date, to: Date): number {
  const MS = 86_400_000;
  return Math.round((to.getTime() - from.getTime()) / MS);
}
