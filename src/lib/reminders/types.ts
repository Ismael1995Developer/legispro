/**
 * Tipos do módulo genérico de lembretes (`EntityReminder`) — reutilizável por
 * qualquer entidade via (targetType, targetId). Não confundir com o Reminder
 * de Agenda (`src/lib/agenda/reminder-repository.ts`), que é disparo de
 * e-mail agendado só para os 4 itens de Agenda (Deadline/Hearing/Booking/
 * AgendaEvent) — este aqui é um lembrete persistente e reaparece
 * diariamente enquanto não for resolvido, para qualquer módulo.
 */

export const REMINDER_TARGET_TYPES = [
  "LEGAL_ACTION",
  "PROCESS",
  "DEADLINE",
  "HEARING",
  "AGENDA_EVENT",
  "BOOKING",
  "ATTENDANCE",
  "CONTRACT",
] as const;
export type ReminderTargetType = (typeof REMINDER_TARGET_TYPES)[number];

export const REMINDER_STATUSES = ["PENDING", "SNOOZED", "RESOLVED"] as const;
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];

export interface EntityReminderDTO {
  id: number;
  targetType: ReminderTargetType;
  targetId: number;
  title: string;
  description: string | null;
  assignedUserId: number | null;
  assignedUserName: string | null;
  dueAt: string;
  status: ReminderStatus;
  snoozedUntil: string | null;
  lastShownAt: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  /** Derivado: vencido (dueAt, ou snoozedUntil se adiado) e ainda não resolvido. */
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderFilters {
  /** Array = escopo DEPARTMENT (RBAC) — "assignedUserId IN (pares do
   * departamento)"; número único = escopo ASSIGNED/SELF ou filtro manual. */
  assignedUserId?: number | number[];
  status?: ReminderStatus;
  /** Só os vencidos e não resolvidos (ignora `status`/`active` quando presente). */
  overdue?: boolean;
  /** Pendentes + adiados, vencidos ou não (ignora `status` quando presente). */
  active?: boolean;
  targetType?: ReminderTargetType;
  targetId?: number;
}

export interface ReminderCounts {
  overdue: number;
  upcoming: number;
  total: number;
}
