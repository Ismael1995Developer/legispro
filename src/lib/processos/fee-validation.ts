import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";
import { dateOnlyKey } from "@/lib/datas";
import {
  FEE_KINDS,
  RECURRING_FREQUENCIES,
  SUCCESS_BASES,
  SUCCUMBENCY_BASE_TYPES,
  SUCCUMBENCY_STATUSES,
} from "./fee-types";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const money = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().positive("Informe um valor maior que zero"),
);

const nonNegativeMoney = z.preprocess((value) => {
  const pre = emptyToUndefined(value);
  if (pre === undefined) return undefined;
  return typeof pre === "string" ? parseMoneyInput(pre) : pre;
}, z.number().min(0, "Valor inválido").optional());

// Incrementos sugeridos de 5 em 5 na UI; o backend aceita 0–100 livremente
// (o pedido permite digitação manual respeitando o intervalo).
const percentage = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().min(0, "Mínimo 0%").max(100, "Máximo 100%"),
);

const optDate = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .refine((v) => dateOnlyKey(v) !== null, "Data inválida")
    .optional(),
);

const positiveDecimal = z.preprocess((value) => {
  const pre = emptyToUndefined(value);
  return typeof pre === "string" ? parseMoneyInput(pre) : pre;
}, z.number().positive("Informe um valor maior que zero").optional());

const feeFields = {
  kind: z.enum(FEE_KINDS),
  percentage: percentage.optional(),
  fixedAmount: money.optional(),
  fixedPaymentPlan: z.enum(["avista", "parcelado", "com_entrada"]).optional(),
  recurringAmount: money.optional(),
  recurringFrequency: z.enum(RECURRING_FREQUENCIES).optional(),
  recurringStartDate: optDate,
  recurringEndDate: optDate,
  recurringOccurrences: z.coerce.number().int().positive().optional(),
  recurringDueDay: z.coerce.number().int().min(1).max(31).optional(),
  recurringAutoRenew: z.boolean().default(false),
  hourlyRate: positiveDecimal,
  estimatedHours: positiveDecimal,
  stageLabel: optionalText(200),
  successBase: z.enum(SUCCESS_BASES).optional(),
  successBaseAmount: positiveDecimal,
  isContingent: z.boolean().default(false),
  notes: optionalText(2000),
};

type FeeFieldsValue = {
  kind: (typeof FEE_KINDS)[number];
  percentage?: number;
  fixedAmount?: number;
  recurringAmount?: number;
  recurringFrequency?: string;
  recurringStartDate?: string;
  hourlyRate?: number;
  stageLabel?: string;
  successBase?: string;
  successBaseAmount?: number;
};

function refineFeeKind(value: FeeFieldsValue, ctx: z.RefinementCtx) {
  const need = (path: keyof FeeFieldsValue, message: string) => {
    if (value[path] === undefined)
      ctx.addIssue({ code: "custom", path: [path], message });
  };
  if (value.kind === "hora") need("hourlyRate", "Informe o valor da hora");
  if (value.kind === "etapa") {
    need("fixedAmount", "Informe o valor da etapa");
    need("stageLabel", "Descreva a etapa (ex.: sentença, recurso)");
  }
  if (value.kind === "exito") {
    need("percentage", "Informe o percentual de êxito");
    need("successBase", "Escolha a base do êxito — não é assumida");
    if (value.successBase && value.successBase !== "causa")
      need("successBaseAmount", "Informe o valor da base escolhida");
  }
  if (
    value.kind === "mista" &&
    value.fixedAmount === undefined &&
    value.percentage === undefined
  )
    ctx.addIssue({
      code: "custom",
      path: ["fixedAmount"],
      message: "Mista: informe o valor fixo e/ou o percentual",
    });
}

export const createFeeConfigurationSchema = z
  .object(feeFields)
  .superRefine((value, ctx) => {
    refineFeeKind(value, ctx);
    if (value.kind === "percentual" && value.percentage === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["percentage"],
        message: "Informe o percentual sobre o valor da causa",
      });
    }
    if (value.kind === "fixo" && value.fixedAmount === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["fixedAmount"],
        message: "Informe o valor fixo dos honorários",
      });
    }
    if (value.kind === "recorrente") {
      if (value.recurringAmount === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["recurringAmount"],
          message: "Informe o valor da recorrência",
        });
      }
      if (!value.recurringFrequency) {
        ctx.addIssue({
          code: "custom",
          path: ["recurringFrequency"],
          message: "Informe a periodicidade",
        });
      }
      if (!value.recurringStartDate) {
        ctx.addIssue({
          code: "custom",
          path: ["recurringStartDate"],
          message: "Informe a data inicial",
        });
      }
    }
  });

export const updateFeeConfigurationSchema = z.object({
  percentage: percentage.optional(),
  fixedAmount: money.optional(),
  fixedPaymentPlan: z.enum(["avista", "parcelado", "com_entrada"]).optional(),
  recurringAmount: money.optional(),
  recurringFrequency: z.enum(RECURRING_FREQUENCIES).optional(),
  recurringStartDate: optDate,
  recurringEndDate: optDate,
  recurringOccurrences: z.coerce.number().int().positive().optional(),
  recurringDueDay: z.coerce.number().int().min(1).max(31).optional(),
  recurringAutoRenew: z.boolean().optional(),
  hourlyRate: positiveDecimal,
  estimatedHours: positiveDecimal,
  stageLabel: optionalText(200),
  successBase: z.enum(SUCCESS_BASES).optional(),
  successBaseAmount: positiveDecimal,
  isContingent: z.boolean().optional(),
  notes: optionalText(2000),
  active: z.boolean().optional(),
});

const positiveId = (message: string) =>
  z.preprocess((v) => Number(v), z.number().int().positive(message));
const optionalId = z.preprocess(
  (v) => (v == null || v === "" ? undefined : Number(v)),
  z.number().int().positive().optional(),
);

/** Honorário independente: cliente obrigatório, contrato e processo
 * opcionais. Escritório vem da sessão, nunca do corpo. */
export const createClientFeeSchema = z
  .object({
    ...feeFields,
    clientId: positiveId("Selecione o cliente"),
    contractId: optionalId,
    processId: optionalId,
  })
  .strict()
  .superRefine((value, ctx) => {
    refineFeeKind(value, ctx);
    if (value.kind === "percentual" && value.percentage === undefined)
      ctx.addIssue({
        code: "custom",
        path: ["percentage"],
        message: "Informe o percentual sobre o valor da causa",
      });
    if (value.kind === "percentual" && !value.processId)
      ctx.addIssue({
        code: "custom",
        path: ["processId"],
        message:
          "Percentual sobre a causa precisa de processo; sem processo, use êxito com base informada.",
      });
    if (value.kind === "fixo" && value.fixedAmount === undefined)
      ctx.addIssue({
        code: "custom",
        path: ["fixedAmount"],
        message: "Informe o valor fixo dos honorários",
      });
    if (value.kind === "recorrente")
      ctx.addIssue({
        code: "custom",
        path: ["kind"],
        message:
          "Honorário recorrente é cadastrado no processo ou como despesa/receita recorrente.",
      });
    if (
      value.kind === "exito" &&
      value.successBase === "causa" &&
      !value.processId
    )
      ctx.addIssue({
        code: "custom",
        path: ["successBase"],
        message: "Base 'valor da causa' precisa de processo vinculado.",
      });
  });

export const updateClientFeeSchema = updateFeeConfigurationSchema
  .extend({ contractId: optionalId.nullable() })
  .strict();

export type ClientFeeCreateInput = z.infer<typeof createClientFeeSchema>;
export type ClientFeeUpdateInput = z.infer<typeof updateClientFeeSchema>;

export const succumbencyFeeSchema = z
  .object({
    hasProvision: z.boolean(),
    type: z.enum(["fixo", "percentual"]).optional(),
    fixedAmount: money.optional(),
    percentage: percentage.optional(),
    baseType: z.enum(SUCCUMBENCY_BASE_TYPES).optional(),
    manualBaseAmount: nonNegativeMoney,
    estimatedAmount: nonNegativeMoney,
    definedAmount: nonNegativeMoney,
    definedAt: optDate,
    status: z.enum(SUCCUMBENCY_STATUSES).default("nao_definido"),
    notes: optionalText(2000),
  })
  .superRefine((value, ctx) => {
    if (!value.hasProvision) return;
    if (!value.type) {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "Selecione o tipo da sucumbência",
      });
      return;
    }
    if (value.type === "fixo" && value.fixedAmount === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["fixedAmount"],
        message: "Informe o valor fixo da sucumbência",
      });
    }
    if (value.type === "percentual") {
      if (value.percentage === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["percentage"],
          message: "Informe o percentual da sucumbência",
        });
      }
      if (!value.baseType) {
        ctx.addIssue({
          code: "custom",
          path: ["baseType"],
          message:
            "Selecione a base de cálculo — não é assumido automaticamente",
        });
      }
      if (
        (value.baseType === "manual" ||
          value.baseType === "valor_condenacao") &&
        value.manualBaseAmount === undefined
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["manualBaseAmount"],
          message: "Informe o valor da base de cálculo",
        });
      }
    }
  });

export type FeeConfigurationCreateInput = z.infer<
  typeof createFeeConfigurationSchema
>;
export type FeeConfigurationUpdateInput = z.infer<
  typeof updateFeeConfigurationSchema
>;
export type SuccumbencyFeeInput = z.infer<typeof succumbencyFeeSchema>;
