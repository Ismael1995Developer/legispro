import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** Filtro global de período do Dashboard executivo (Épico 02.2). */
export const executivePeriodQuerySchema = z.object({
  kind: z.preprocess(
    emptyToUndefined,
    z.enum(["month", "quarter", "year"]).default("month"),
  ),
  year: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(2000).max(2100).optional(),
  ),
  month: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(12).optional(),
  ),
  quarter: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(4).optional(),
  ),
});

export type ExecutivePeriodQuery = z.infer<typeof executivePeriodQuerySchema>;

/** "Acompanhamento processual": o período mais a área (slug) opcional. */
export const processTrackingQuerySchema = executivePeriodQuerySchema.extend({
  area: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^[a-z_]{2,40}$/)
      .optional(),
  ),
});
