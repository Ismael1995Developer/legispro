import { z } from "zod";
import { dateOnlyKey } from "@/lib/datas";
import { requestKeyField } from "@/lib/request-key";

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;
const optText = (max: number) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());
const num = (v: unknown) =>
  typeof v === "string" ? Number(v.replace(",", ".")) : v;
const money = z.preprocess(
  num,
  z.number().positive("Informe um valor maior que zero").max(1e11),
);
const optMoneyZero = z.preprocess(
  (v) => (emptyToUndef(v) === undefined ? undefined : num(v)),
  z.number().min(0, "Valor não pode ser negativo").max(1e11).optional(),
);
const percent = z.preprocess(
  num,
  z.number().min(0).max(100, "Percentual entre 0 e 100"),
);
const date = z.string().refine((v) => dateOnlyKey(v) !== null, "Data inválida");
const optDate = z.preprocess(emptyToUndef, date.optional());
const month = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Competência no formato AAAA-MM");
const id = z.preprocess((v) => Number(v), z.number().int().positive());
const optId = z.preprocess(
  (v) => (v == null || v === "" ? undefined : Number(v)),
  z.number().int().positive().optional(),
);

const requireKey = (value: { requestKey?: string }, ctx: z.RefinementCtx) => {
  if (!value.requestKey)
    ctx.addIssue({
      code: "custom",
      path: ["requestKey"],
      message: "Chave da requisição ausente",
    });
};

export const createPartnerSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome do sócio").max(200),
    userId: optId,
    sharePercent: percent,
    startDate: date,
    endDate: optDate,
  })
  .strict();

export const updatePartnerSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    userId: optId.nullable(),
    sharePercent: percent.optional(),
    endDate: optDate.nullable(),
  })
  .strict();

export const createPlanSchema = z
  .object({
    mode: z.enum(["fixo", "percentual_referencia"]),
    amount: optMoneyZero,
    referencePercent: z.preprocess(
      (v) => (emptyToUndef(v) === undefined ? undefined : num(v)),
      percent.optional(),
    ),
    referenceLabel: optText(120),
    inssRate: z.preprocess(
      (v) => (emptyToUndef(v) === undefined ? 11 : num(v)),
      percent,
    ),
    employerRate: z.preprocess(
      (v) => (emptyToUndef(v) === undefined ? 20 : num(v)),
      percent,
    ),
    validFrom: date,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.mode === "fixo" && !(v.amount && v.amount > 0))
      ctx.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Informe o valor do pró-labore",
      });
    if (v.mode === "percentual_referencia") {
      if (!(v.referencePercent && v.referencePercent > 0))
        ctx.addIssue({
          code: "custom",
          path: ["referencePercent"],
          message: "Informe o percentual",
        });
      if (!v.referenceLabel)
        ctx.addIssue({
          code: "custom",
          path: ["referenceLabel"],
          message: "Informe a referência do percentual",
        });
    }
  });

export const createProLaboreEventSchema = z
  .object({
    partnerId: id,
    competenceMonth: month,
    paymentDate: date,
    /** Vencimento de INSS/IRRF retidos; padrão dia 20 do mês seguinte. */
    guideDueDate: optDate,
    grossAmount: money,
    irrfWithheld: optMoneyZero,
    /** Sobrescreve as alíquotas do plano (raro; fica no evento). */
    inssRate: z.preprocess(
      (v) => (emptyToUndef(v) === undefined ? undefined : num(v)),
      percent.optional(),
    ),
    employerRate: z.preprocess(
      (v) => (emptyToUndef(v) === undefined ? undefined : num(v)),
      percent.optional(),
    ),
    requestKey: requestKeyField,
  })
  .strict()
  .superRefine(requireKey);

export const createDistributionSchema = z
  .object({
    partnerId: id,
    amount: money,
    distributionDate: date,
    notes: optText(1000),
    aboveProfitConfirmed: z.boolean().optional(),
    aboveProfitReason: optText(500),
    requestKey: requestKeyField,
  })
  .strict()
  .superRefine((v, ctx) => {
    requireKey(v, ctx);
    if (v.aboveProfitConfirmed && (v.aboveProfitReason?.length ?? 0) < 10)
      ctx.addIssue({
        code: "custom",
        path: ["aboveProfitReason"],
        message:
          "Explique a distribuição acima do lucro (mínimo 10 caracteres)",
      });
  });

export const updateSettingsSchema = z
  .object({
    structure: z.enum(["individual", "unipessoal", "multiplos"]).optional(),
    operationalReserveAmount: optMoneyZero,
    taxReservePercent: z.preprocess(
      (v) => (emptyToUndef(v) === undefined ? undefined : num(v)),
      percent.optional(),
    ),
    marginTargetPercent: z.preprocess(
      (v) => (v === "" ? null : v == null ? v : num(v)),
      percent.nullable().optional(),
    ),
    inssCeiling: z.preprocess(
      (v) => (v === "" ? null : v == null ? v : num(v)),
      z.number().positive().max(1e9).nullable().optional(),
    ),
  })
  .strict();

export type CreatePartnerInput = z.infer<typeof createPartnerSchema>;
export type UpdatePartnerInput = z.infer<typeof updatePartnerSchema>;
export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type CreateProLaboreEventInput = z.infer<
  typeof createProLaboreEventSchema
>;
export type CreateDistributionInput = z.infer<typeof createDistributionSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
