import { z } from "zod";

/** Tipos de evento avulso oferecidos no popup "Novo evento". */
export const EVENT_TYPES = [
  "Compromisso",
  "Reunião",
  "Tarefa",
  "Audiência",
  "Prazo",
  "Outro",
] as const;

const hhmm = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

export const createEventSchema = z
  .object({
    title: z.string().trim().min(2, "Informe um título."),
    description: z.string().trim().optional(),
    tipo: z.enum(EVENT_TYPES).default("Compromisso"),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use AAAA-MM-DD)."),
    allDay: z.boolean().default(false),
    startTime: z.string().regex(hhmm, "Horário inválido.").optional(),
    endTime: z.string().regex(hhmm, "Horário inválido.").optional(),
    modality: z.enum(["presencial", "online"]).default("presencial"),
    location: z.string().trim().optional(),
    createMeet: z.boolean().default(false),
  })
  .refine((v) => v.allDay || Boolean(v.startTime), {
    message: "Informe o horário de início ou marque 'dia inteiro'.",
    path: ["startTime"],
  });

export type CreateEventInput = z.infer<typeof createEventSchema>;
