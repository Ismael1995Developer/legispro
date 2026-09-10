import { z } from "zod";

const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Informe uma cor no formato #RRGGBB");

export const createTagSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da tag").max(60),
  // DECOUPLE-06 — #8b0000 é hoje a cor primária de TODO o app (--brand-primary
  // em src/app/globals.css, usada em `bg-primary`/`text-primary` em telas
  // reais do painel). Existe uma cor candidata documentada para o futuro
  // (#14345A), mas migrar o tema inteiro é explicitamente fora do escopo
  // desta fase — trocar só este default criaria uma tag visualmente
  // inconsistente com o resto do painel enquanto o tema não muda de verdade.
  color: colorSchema.default("#8b0000"),
});

export const updateTagSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  color: colorSchema.optional(),
  archived: z.boolean().optional(),
});

export type TagCreateInput = z.infer<typeof createTagSchema>;
export type TagUpdateInput = z.infer<typeof updateTagSchema>;
