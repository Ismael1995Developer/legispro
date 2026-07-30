/**
 * Conversão pura (sem I/O) entre o status nativo de cada modelo e as 5
 * colunas do Kanban (A_FAZER | EM_ANDAMENTO | AGUARDANDO | CONCLUIDO |
 * CANCELADO). Prazo/Audiência/Agendamento não têm as 5 semânticas nativas —
 * quando a coluna de destino não é representável no modelo original, a
 * função de "kanban → nativo" devolve `null` e o chamador rejeita o move
 * (card volta pro lugar, com uma mensagem clara) em vez de inventar um
 * estado que o modelo não tem.
 */

import type { AgendaStatus } from "./labels";

/** Reunião nunca aparece no Kanban operacional (pedido explícito). */
export const KANBAN_EXCLUDED_CATEGORIES = ["REUNIAO"] as const;

export function isKanbanEligibleCategory(category: string): boolean {
  return !(KANBAN_EXCLUDED_CATEGORIES as readonly string[]).includes(category);
}

/* ------------------------------- Prazo -------------------------------- */
// Deadline só distingue concluído/não concluído (via completedAt) — sem
// "em andamento"/"aguardando" nativos.

export function deadlineStatusToKanban(completedAt: Date | null): AgendaStatus {
  return completedAt ? "CONCLUIDO" : "A_FAZER";
}

export function kanbanStatusToDeadlineUpdate(
  target: AgendaStatus,
): { completedAt: Date | null } | null {
  if (target === "CONCLUIDO") return { completedAt: new Date() };
  if (target === "A_FAZER") return { completedAt: null };
  return null;
}

/* ------------------------------ Audiência ------------------------------ */

const HEARING_TO_KANBAN: Record<string, AgendaStatus> = {
  agendada: "A_FAZER",
  adiada: "AGUARDANDO",
  realizada: "CONCLUIDO",
  cancelada: "CANCELADO",
};

export function hearingStatusToKanban(status: string): AgendaStatus {
  return HEARING_TO_KANBAN[status] ?? "A_FAZER";
}

const KANBAN_TO_HEARING: Partial<Record<AgendaStatus, string>> = {
  A_FAZER: "agendada",
  AGUARDANDO: "adiada",
  CONCLUIDO: "realizada",
  CANCELADO: "cancelada",
};

export function kanbanStatusToHearingUpdate(
  target: AgendaStatus,
): { status: string } | null {
  const status = KANBAN_TO_HEARING[target];
  return status ? { status } : null;
}

/* ----------------------------- Agendamento ----------------------------- */

const BOOKING_TO_KANBAN: Record<string, AgendaStatus> = {
  NOVO: "A_FAZER",
  CONFIRMADO: "EM_ANDAMENTO",
  CONCLUIDO: "CONCLUIDO",
  CANCELADO: "CANCELADO",
};

export function bookingStatusToKanban(status: string): AgendaStatus {
  return BOOKING_TO_KANBAN[status] ?? "A_FAZER";
}

const KANBAN_TO_BOOKING: Partial<Record<AgendaStatus, string>> = {
  A_FAZER: "NOVO",
  EM_ANDAMENTO: "CONFIRMADO",
  CONCLUIDO: "CONCLUIDO",
  CANCELADO: "CANCELADO",
};

export function kanbanStatusToBookingUpdate(
  target: AgendaStatus,
): { status: string } | null {
  const status = KANBAN_TO_BOOKING[target];
  return status ? { status } : null;
}

/** Booking não tem coluna de prioridade própria — reaproveita `urgency`
 * (decisão de arquitetura: evita 2 campos com escalas diferentes). */
export function bookingUrgencyToPriority(urgency: string): string {
  if (urgency === "high") return "urgente";
  if (urgency === "low") return "baixa";
  return "normal";
}
