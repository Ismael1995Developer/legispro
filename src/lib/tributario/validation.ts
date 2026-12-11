import { z } from "zod";
import { dateOnlyKey } from "@/lib/datas";

export const TAX_REGIMES = [
  "simples_iv",
  "simples_iv_ibs_cbs_fora",
  "presumido",
  "real",
  "pf",
  "personalizado",
] as const;
export const TAX_MODES = [
  "reserva_percentual",
  "estimativa",
  "apurado_contador",
] as const;
export const IBS_CBS_COLLECTIONS = ["dentro", "fora", "a_confirmar"] as const;

export const TAX_REGIME_LABELS: Record<(typeof TAX_REGIMES)[number], string> = {
  simples_iv: "Simples Nacional — Anexo IV",
  simples_iv_ibs_cbs_fora: "Simples Anexo IV com IBS/CBS por fora",
  presumido: "Lucro Presumido",
  real: "Lucro Real",
  pf: "Pessoa física (carnê-leão)",
  personalizado: "Personalizado",
};

export const TAX_MODE_LABELS: Record<(typeof TAX_MODES)[number], string> = {
  reserva_percentual: "Reserva percentual",
  estimativa: "Estimativa pelo Anexo IV",
  apurado_contador: "Valor apurado pelo contador",
};

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;
const num = (v: unknown) =>
  typeof v === "string" ? Number(v.replace(",", ".")) : v;
const optPercent = z.preprocess(
  (v) => (emptyToUndef(v) === undefined || v === null ? undefined : num(v)),
  z.number().min(0).max(100, "Percentual entre 0 e 100").optional(),
);
const date = z.string().refine((v) => dateOnlyKey(v) !== null, "Data inválida");
const optDate = z.preprocess(emptyToUndef, date.optional());
export const periodMonthSchema = z
  .string()
  .regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Mês no formato AAAA-MM");
const optMoney = z.preprocess(
  (v) => (emptyToUndef(v) === undefined || v === null ? undefined : num(v)),
  z.number().min(0).max(1e11).optional(),
);

export const createTaxProfileSchema = z
  .object({
    regime: z.enum(TAX_REGIMES),
    mode: z.enum(TAX_MODES),
    uf: z.preprocess(
      emptyToUndef,
      z.string().trim().length(2, "UF com 2 letras").toUpperCase().optional(),
    ),
    municipality: z.preprocess(
      emptyToUndef,
      z.string().trim().max(120).optional(),
    ),
    ibsCbsCollection: z.enum(IBS_CBS_COLLECTIONS).default("a_confirmar"),
    ibsCbsRatePercent: optPercent,
    reservePercent: optPercent,
    art127Eligible: z.boolean().default(false),
    art127ConfirmedAt: optDate,
    art127ValidFrom: optDate,
    art127ValidTo: optDate,
    openedAt: optDate,
    /** { "AAAA-MM": valor } informado pelo contador. */
    priorMonthlyRevenue: z
      .record(
        z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
        z.preprocess(num, z.number().min(0).max(1e11)),
      )
      .optional(),
    validFrom: date,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.mode === "reserva_percentual" && v.reservePercent === undefined)
      ctx.addIssue({
        code: "custom",
        path: ["reservePercent"],
        message: "Informe o percentual da reserva",
      });
    if (
      v.mode === "estimativa" &&
      v.regime !== "simples_iv" &&
      v.regime !== "simples_iv_ibs_cbs_fora"
    )
      ctx.addIssue({
        code: "custom",
        path: ["mode"],
        message:
          "Na v1, estimativa só para Simples Anexo IV. Use reserva ou o valor do contador.",
      });
    if (v.art127Eligible && !v.art127ConfirmedAt)
      ctx.addIssue({
        code: "custom",
        path: ["art127ConfirmedAt"],
        message:
          "Informe quando o contador confirmou a elegibilidade ao art. 127",
      });
  });

export const saveAssessmentSchema = z
  .object({
    assessedAmount: optMoney.nullable(),
    dueDate: optDate.nullable(),
  })
  .strict();

export const closeAssessmentSchema = z
  .object({
    createPaymentEntry: z.boolean().default(false),
    dueDate: optDate,
  })
  .strict();

export const reopenAssessmentSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(10, "Explique a reabertura (mínimo 10 caracteres)")
      .max(500),
  })
  .strict();

export const markPreviouslyTaxedSchema = z
  .object({
    entryIds: z.array(z.number().int().positive()).min(1).max(500),
    undo: z.boolean().default(false),
    /** Confirmação explícita de que o contador validou a lista. */
    accountantConfirmation: z.literal(true, {
      error: "Confirme que o contador validou a lista",
    }),
  })
  .strict();

export type CreateTaxProfileInput = z.infer<typeof createTaxProfileSchema>;
export type SaveAssessmentInput = z.infer<typeof saveAssessmentSchema>;
export type CloseAssessmentInput = z.infer<typeof closeAssessmentSchema>;
export type MarkPreviouslyTaxedInput = z.infer<
  typeof markPreviouslyTaxedSchema
>;
