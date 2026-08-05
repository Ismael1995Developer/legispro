import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";
import { AGREEMENT_STATUSES } from "./status";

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

const money = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().positive("Informe um valor maior que zero"),
);

const date = z
  .string()
  .min(1, "Informe a data")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Data inválida");

export const agreementFiltersSchema = z.object({
  q: optionalText(120),
  clientId: optionalId,
  responsibleId: optionalId,
  type: z.enum(["receita", "despesa"]).optional(),
  status: z.enum(AGREEMENT_STATUSES).optional(),
  from: z.preprocess(emptyToUndefined, date.optional()),
  to: z.preprocess(emptyToUndefined, date.optional()),
  createdFrom: z.preprocess(emptyToUndefined, date.optional()),
  createdTo: z.preprocess(emptyToUndefined, date.optional()),
  sort: z.enum(["dueDate", "amount", "client", "status"]).default("dueDate"),
  direction: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
});

export const createAgreementSchema = z.object({
  clientId: requiredId("Selecione o cliente"),
  processId: optionalId,
  responsibleId: optionalId,
  agreementNumber: optionalText(80),
  type: z.enum(["receita", "despesa"]),
  notes: optionalText(2000),
  installmentCount: z.coerce.number().int().min(1).max(120),
  installmentAmount: money,
  firstDueDate: date,
  frequency: z.enum(["weekly", "fortnightly", "monthly"]).default("monthly"),
});

export const updateAgreementSchema = z.object({
  processId: optionalId.nullable().optional(),
  responsibleId: optionalId.nullable().optional(),
  agreementNumber: optionalText(80).nullable().optional(),
  notes: optionalText(2000).nullable().optional(),
});

export const updateAgreementInstallmentSchema = z
  .object({
    amount: money.optional(),
    dueDate: date.optional(),
    paid: z.boolean().optional(),
    paidAt: z.preprocess(emptyToUndefined, date.optional()),
    paidAmount: money.optional(),
    canceled: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.paid === true && !value.paidAt) {
      ctx.addIssue({
        code: "custom",
        path: ["paidAt"],
        message: "Informe a data efetiva do pagamento",
      });
    }
    if (value.paid && value.canceled) {
      ctx.addIssue({
        code: "custom",
        path: ["canceled"],
        message: "Uma parcela paga não pode ser cancelada",
      });
    }
  });

export type AgreementFilters = z.infer<typeof agreementFiltersSchema>;
export type AgreementCreateInput = z.infer<typeof createAgreementSchema>;
export type AgreementUpdateInput = z.infer<typeof updateAgreementSchema>;
export type AgreementInstallmentUpdateInput = z.infer<
  typeof updateAgreementInstallmentSchema
>;
