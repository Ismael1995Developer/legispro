import { describe, it, expect } from "vitest";
import {
  createAgendaEventSchema,
  updateAgendaEventSchema,
  updateAgendaEventStatusSchema,
} from "./agenda-event-validation";

const VALID_BASE = {
  title: "Reunião com cliente",
  category: "REUNIAO" as const,
  date: "2026-08-10",
  allDay: false,
  startTime: "14:00",
};

describe("createAgendaEventSchema", () => {
  it("aceita um evento mínimo válido", () => {
    const r = createAgendaEventSchema.safeParse(VALID_BASE);
    expect(r.success).toBe(true);
  });

  it("rejeita título vazio", () => {
    const r = createAgendaEventSchema.safeParse({ ...VALID_BASE, title: "" });
    expect(r.success).toBe(false);
  });

  it("aceita as categorias de evento avulso (Reunião, Audiência, Perícia, Prazo, Tarefa, Outro)", () => {
    for (const category of [
      "REUNIAO",
      "AUDIENCIA",
      "PERICIA",
      "PRAZO",
      "TAREFA",
      "OUTRO",
    ] as const) {
      const r = createAgendaEventSchema.safeParse({ ...VALID_BASE, category });
      expect(r.success).toBe(true);
    }
  });

  it("rejeita AGENDAMENTO (reservado para o Booking criado pelo site)", () => {
    const r = createAgendaEventSchema.safeParse({
      ...VALID_BASE,
      category: "AGENDAMENTO",
    });
    expect(r.success).toBe(false);
  });

  it("exige startTime quando não é dia inteiro", () => {
    const r = createAgendaEventSchema.safeParse({
      ...VALID_BASE,
      startTime: undefined,
    });
    expect(r.success).toBe(false);
  });

  it("dispensa startTime quando allDay é true", () => {
    const r = createAgendaEventSchema.safeParse({
      ...VALID_BASE,
      allDay: true,
      startTime: undefined,
    });
    expect(r.success).toBe(true);
  });

  it("rejeita data em formato inválido", () => {
    const r = createAgendaEventSchema.safeParse({
      ...VALID_BASE,
      date: "10/08/2026",
    });
    expect(r.success).toBe(false);
  });

  it("aplica default de prioridade normal", () => {
    const r = createAgendaEventSchema.safeParse(VALID_BASE);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.priority).toBe("normal");
  });

  it("responsável é opcional no schema (repositório aplica o fallback para o criador)", () => {
    const r = createAgendaEventSchema.safeParse(VALID_BASE);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.responsibleId).toBeUndefined();
  });
});

describe("updateAgendaEventSchema", () => {
  it("aceita reenvio completo do formulário com status", () => {
    const r = updateAgendaEventSchema.safeParse({
      ...VALID_BASE,
      status: "EM_ANDAMENTO",
    });
    expect(r.success).toBe(true);
  });

  it("rejeita status fora do enum de 5 estados", () => {
    const r = updateAgendaEventSchema.safeParse({
      ...VALID_BASE,
      status: "FEITO",
    });
    expect(r.success).toBe(false);
  });
});

describe("updateAgendaEventStatusSchema", () => {
  it("aceita apenas um status válido (usado pelo Kanban)", () => {
    expect(
      updateAgendaEventStatusSchema.safeParse({ status: "CONCLUIDO" }).success,
    ).toBe(true);
    expect(
      updateAgendaEventStatusSchema.safeParse({ status: "INVALIDO" }).success,
    ).toBe(false);
  });
});

describe("reminderOffsets sem repetidos (Feature-031.5)", () => {
  it("[60, 60, 1440] vira [60, 1440] (o banco tem unique por evento + antecedência)", () => {
    const parsed = createAgendaEventSchema.parse({
      title: "Reunião",
      category: "REUNIAO",
      date: "2026-09-30",
      allDay: true,
      reminderOffsets: [60, 60, 1440],
    });
    expect(parsed.reminderOffsets).toEqual([60, 1440]);
  });
});
