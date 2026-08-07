import { z } from "zod";

const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Informe uma cor no formato #RRGGBB");

export const createTagSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da tag").max(60),
  color: colorSchema.default("#8b0000"),
});

export const updateTagSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  color: colorSchema.optional(),
  archived: z.boolean().optional(),
});

export type TagCreateInput = z.infer<typeof createTagSchema>;
export type TagUpdateInput = z.infer<typeof updateTagSchema>;
