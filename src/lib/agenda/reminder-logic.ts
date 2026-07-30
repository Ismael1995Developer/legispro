/**
 * Regras puras de lembrete (sem I/O) — isoladas para poder testar sem banco:
 * cálculo de `scheduledFor` e a decisão "ainda vale a pena enviar?".
 */

export function computeScheduledFor(start: Date, offsetMinutes: number): Date {
  return new Date(start.getTime() - offsetMinutes * 60_000);
}

/**
 * Um lembrete só deve ser enviado se o item pai ainda existir, não estiver
 * num status terminal (concluído/cancelado/equivalente) e seu horário ainda
 * não tiver passado — evita notificar sobre algo já concluído, cancelado ou
 * no passado (inclusive quando o cron fica um tempo sem rodar).
 */
export function shouldSendReminder(
  input: { status: string; startAt: Date; terminalStatuses: readonly string[] },
  now: Date,
): boolean {
  if (input.terminalStatuses.includes(input.status)) return false;
  if (input.startAt.getTime() < now.getTime()) return false;
  return true;
}

export const TERMINAL_STATUSES = {
  agendaEvent: ["CONCLUIDO", "CANCELADO"],
  // Deadline não tem coluna status (é derivado de completedAt) — o chamador
  // passa status: "CONCLUIDO" quando completedAt !== null, senão "PENDENTE".
  deadline: ["CONCLUIDO"],
  hearing: ["realizada", "adiada", "cancelada"],
  booking: ["CONCLUIDO", "CANCELADO"],
} as const;
