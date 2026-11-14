import { z } from "zod";
import { AGENDA_CATEGORIES, STANDALONE_EVENT_CATEGORIES } from "./labels";

const hhmm = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

const base = {
  title: z.string().trim().min(2, "Informe um título."),
  description: z.string().trim().optional(),
  category: z.enum(STANDALONE_EVENT_CATEGORIES),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use AAAA-MM-DD)."),
  allDay: z.boolean().default(false),
  startTime: z.string().regex(hhmm, "Horário inválido.").optional(),
  endTime: z.string().regex(hhmm, "Horário inválido.").optional(),
  modality: z.enum(["presencial", "online"]).default("presencial"),
  location: z.string().trim().optional(),
  createMeet: z.boolean().default(false),
  priority: z.enum(["baixa", "normal", "alta", "urgente"]).default("normal"),
  responsibleId: z.number().int().positive().nullable().optional(),
  clientId: z.number().int().positive().nullable().optional(),
  processId: z.number().int().positive().nullable().optional(),
  participantIds: z.array(z.number().int().positive()).default([]),
  reminderOffsets: z
    .array(z.number().int().positive())
    .default([])
    // sem repetidos: o banco tem @@unique([evento, offsetMinutes])
    .transform((offsets) => [...new Set(offsets)]),
  notes: z.string().trim().optional(),
};

const timeRefinement = (v: { allDay: boolean; startTime?: string }) =>
  v.allDay || Boolean(v.startTime);

export const createAgendaEventSchema = z.object(base).refine(timeRefinement, {
  message: "Informe o horário de início ou marque 'dia inteiro'.",
  path: ["startTime"],
});

/**
 * Edição reenvia o formulário inteiro (mesmo shape da criação) + status.
 * Categoria aceita as 6 (não só as 3 do modal "Novo evento"): eventos
 * "sombra" do Google podem ter sido classificados como Prazo/Audiência/
 * Agendamento e o usuário precisa poder corrigir manualmente.
 */
export const updateAgendaEventSchema = z
  .object({
    ...base,
    category: z.enum(AGENDA_CATEGORIES),
    status: z
      .enum(["A_FAZER", "EM_ANDAMENTO", "AGUARDANDO", "CONCLUIDO", "CANCELADO"])
      .default("A_FAZER"),
  })
  .refine(timeRefinement, {
    message: "Informe o horário de início ou marque 'dia inteiro'.",
    path: ["startTime"],
  });

/** Usado só pelo Kanban (Fase 8) — move o card sem reenviar o formulário. */
export const updateAgendaEventStatusSchema = z.object({
  status: z.enum([
    "A_FAZER",
    "EM_ANDAMENTO",
    "AGUARDANDO",
    "CONCLUIDO",
    "CANCELADO",
  ]),
});

export type CreateAgendaEventInput = z.infer<typeof createAgendaEventSchema>;
export type UpdateAgendaEventInput = z.infer<typeof updateAgendaEventSchema>;
