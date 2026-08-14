import { describe, it, expect } from "vitest";
import {
  isKanbanEligibleCategory,
  deadlineStatusToKanban,
  kanbanStatusToDeadlineUpdate,
  hearingStatusToKanban,
  kanbanStatusToHearingUpdate,
  bookingStatusToKanban,
  kanbanStatusToBookingUpdate,
  bookingUrgencyToPriority,
} from "./kanban-status";

describe("isKanbanEligibleCategory", () => {
  it("exclui Reunião do Kanban", () => {
    expect(isKanbanEligibleCategory("REUNIAO")).toBe(false);
  });

  it("inclui as demais categorias", () => {
    for (const c of [
      "PRAZO",
      "AUDIENCIA",
      "AGENDAMENTO",
      "PERICIA",
      "TAREFA",
      "OUTRO",
    ]) {
      expect(isKanbanEligibleCategory(c)).toBe(true);
    }
  });
});

describe("Deadline <-> Kanban", () => {
  it("sem completedAt -> A_FAZER; com completedAt -> CONCLUIDO", () => {
    expect(deadlineStatusToKanban(null)).toBe("A_FAZER");
    expect(deadlineStatusToKanban(new Date())).toBe("CONCLUIDO");
  });

  it("mover para CONCLUIDO define completedAt; para A_FAZER limpa", () => {
    expect(
      kanbanStatusToDeadlineUpdate("CONCLUIDO")?.completedAt,
    ).toBeInstanceOf(Date);
    expect(kanbanStatusToDeadlineUpdate("A_FAZER")).toEqual({
      completedAt: null,
    });
  });

  it("rejeita colunas que o Prazo não representa", () => {
    expect(kanbanStatusToDeadlineUpdate("EM_ANDAMENTO")).toBeNull();
    expect(kanbanStatusToDeadlineUpdate("AGUARDANDO")).toBeNull();
    expect(kanbanStatusToDeadlineUpdate("CANCELADO")).toBeNull();
  });
});

describe("Hearing <-> Kanban", () => {
  it("mapeia os 4 status nativos", () => {
    expect(hearingStatusToKanban("agendada")).toBe("A_FAZER");
    expect(hearingStatusToKanban("adiada")).toBe("AGUARDANDO");
    expect(hearingStatusToKanban("realizada")).toBe("CONCLUIDO");
    expect(hearingStatusToKanban("cancelada")).toBe("CANCELADO");
  });

  it("mover para AGUARDANDO grava 'adiada'", () => {
    expect(kanbanStatusToHearingUpdate("AGUARDANDO")).toEqual({
      status: "adiada",
    });
  });

  it("rejeita EM_ANDAMENTO (audiência não tem esse estado)", () => {
    expect(kanbanStatusToHearingUpdate("EM_ANDAMENTO")).toBeNull();
  });
});

describe("Booking <-> Kanban", () => {
  it("CONFIRMADO mapeia para EM_ANDAMENTO", () => {
    expect(bookingStatusToKanban("CONFIRMADO")).toBe("EM_ANDAMENTO");
  });

  it("mover para EM_ANDAMENTO grava CONFIRMADO", () => {
    expect(kanbanStatusToBookingUpdate("EM_ANDAMENTO")).toEqual({
      status: "CONFIRMADO",
    });
  });

  it("rejeita AGUARDANDO (agendamento não tem esse estado)", () => {
    expect(kanbanStatusToBookingUpdate("AGUARDANDO")).toBeNull();
  });
});

describe("bookingUrgencyToPriority", () => {
  it("mapeia a escala de urgência para a de prioridade", () => {
    expect(bookingUrgencyToPriority("high")).toBe("urgente");
    expect(bookingUrgencyToPriority("medium")).toBe("normal");
    expect(bookingUrgencyToPriority("low")).toBe("baixa");
  });
});
