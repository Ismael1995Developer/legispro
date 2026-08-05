import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const requiredId = (message: string) =>
  z.preprocess((value) => Number(value), z.number().int().positive(message));

const optionalId = z.preprocess(
  (value) => (value == null || value === "" ? undefined : Number(value)),
  z.number().int().positive().optional(),
);

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalDate = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), "Data inválida")
    .optional(),
);

export const ACTION_PRIORITIES = [
  "baixa",
  "normal",
  "alta",
  "urgente",
] as const;

const checklistItem = z.object({
  title: z.string().trim().min(1, "Descreva o item").max(255),
  completed: z.boolean().default(false),
});

export const legalActionFiltersSchema = z.object({
  q: optionalText(120),
  clientId: optionalId,
  responsibleId: optionalId,
  stageId: optionalId,
  actionType: optionalText(80),
  createdFrom: optionalDate,
  createdTo: optionalDate,
  dueFrom: optionalDate,
  dueTo: optionalDate,
  priority: z.enum(ACTION_PRIORITIES).optional(),
  overdue: z
    .preprocess((value) => value === "true" || value === true, z.boolean())
    .optional(),
  view: z.enum(["kanban", "list"]).default("kanban"),
  page: z.coerce.number().int().min(1).default(1),
});

export const createLegalActionSchema = z.object({
  title: z.string().trim().min(2, "Informe o título").max(180),
  actionType: z.string().trim().min(2, "Informe o tipo da ação").max(80),
  clientId: requiredId("Selecione o cliente"),
  processId: optionalId,
  responsibleId: optionalId,
  stageId: optionalId,
  priority: z.enum(ACTION_PRIORITIES).default("normal"),
  contractSignedAt: optionalDate,
  dueDate: optionalDate,
  description: optionalText(4000),
  notes: optionalText(2000),
  checklist: z.array(checklistItem).max(50).default([]),
  documentIds: z.array(z.number().int().positive()).max(50).default([]),
});

export const updateLegalActionSchema = createLegalActionSchema
  .omit({ clientId: true, stageId: true })
  .partial()
  .extend({
    clientId: optionalId,
    processId: optionalId.nullable().optional(),
    responsibleId: optionalId.nullable().optional(),
    contractSignedAt: optionalDate.nullable().optional(),
    dueDate: optionalDate.nullable().optional(),
    description: optionalText(4000).nullable().optional(),
    notes: optionalText(2000).nullable().optional(),
  });

export const moveLegalActionSchema = z.object({
  stageId: requiredId("Selecione a etapa"),
});

export const createLegalActionStageSchema = z.object({
  name: z.string().trim().min(2).max(80),
  key: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[A-Z0-9_]+$/, "Use apenas letras maiúsculas, números e _"),
  color: z.string().trim().min(2).max(30).default("gray"),
  sortOrder: z.coerce.number().int().min(0).max(10000).default(0),
});

export const updateLegalActionStageSchema = createLegalActionStageSchema
  .omit({ key: true })
  .partial()
  .extend({ active: z.boolean().optional() });

export type LegalActionFilters = z.infer<typeof legalActionFiltersSchema>;
export type LegalActionCreateInput = z.infer<typeof createLegalActionSchema>;
export type LegalActionUpdateInput = z.infer<typeof updateLegalActionSchema>;
export type LegalActionStageCreateInput = z.infer<
  typeof createLegalActionStageSchema
>;
export type LegalActionStageUpdateInput = z.infer<
  typeof updateLegalActionStageSchema
>;
