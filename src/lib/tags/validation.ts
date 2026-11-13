import { z } from "zod";
import { BRAND_COLORS } from "@/config/brand";

const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Informe uma cor no formato #RRGGBB");

export const createTagSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da tag").max(60),
  // DECOUPLE-06 — o default acompanha a cor primária do app (azul-marinho
  // da marca). Tags já gravadas mantêm a cor escolhida.
  color: colorSchema.default(BRAND_COLORS.navy),
});

export const updateTagSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  color: colorSchema.optional(),
  archived: z.boolean().optional(),
});

export type TagCreateInput = z.infer<typeof createTagSchema>;
export type TagUpdateInput = z.infer<typeof updateTagSchema>;
