/**
 * Schemas de validação (Zod) do módulo de Clientes — fonte única de verdade
 * para a API e para o formulário (react-hook-form via zodResolver).
 * Campos vazios de formulário ("") são normalizados para `undefined`.
 */

import { z } from "zod";
import { isValidCpf, isValidCnpj } from "./cpf-cnpj";
import { parseMoneyInput } from "@/lib/money";

/** "" / null / undefined → undefined; caso contrário mantém o valor. */
const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

/** Texto opcional (trim; "" vira undefined). */
const optStr = (max = 255) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

/** Documento opcional → apenas dígitos; "" vira undefined. */
const optDigits = z.preprocess((v) => {
  if (v == null) return undefined;
  const d = String(v).replace(/\D/g, "");
  return d === "" ? undefined : d;
}, z.string().optional());

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const optEmail = z.preprocess(
  emptyToUndef,
  z
    .string()
    .trim()
    .refine((v) => EMAIL_RE.test(v), "E-mail inválido")
    .optional(),
);

/** Número opcional (aceita string com vírgula decimal vinda de inputs). */
const optNumber = z.preprocess((v) => {
  if (v === "" || v == null) return undefined;
  if (typeof v === "string") return parseMoneyInput(v);
  return v;
}, z.number().nonnegative("Valor inválido").optional());

const optInt = z.preprocess((v) => {
  if (v === "" || v == null) return undefined;
  if (typeof v === "string") return parseInt(v, 10);
  return v;
}, z.number().int().nonnegative().optional());

const clientObject = z.object({
  type: z.enum(["PF", "PJ"]),
  name: z.string().trim().min(2, "Informe o nome completo").max(255),
  cpf: optDigits,
  cnpj: optDigits,
  rg: optStr(40),
  email: optEmail,
  phone: optStr(40),
  cellphone: optStr(40),
  whatsapp: optStr(40),
  birthDate: optStr(10),
  gender: z.preprocess(emptyToUndef, z.enum(["M", "F", "O"]).optional()),
  maritalStatus: z.preprocess(
    emptyToUndef,
    z
      .enum(["solteiro", "casado", "divorciado", "viuvo", "uniao_estavel"])
      .optional(),
  ),
  profession: optStr(120),
  nationality: optStr(60),
  company: optStr(180),
  companyCnpj: optDigits,
  zipCode: optStr(12),
  address: optStr(255),
  number: optStr(20),
  complement: optStr(120),
  neighborhood: optStr(120),
  city: optStr(120),
  state: optStr(40),
  country: optStr(60),
  isUnderprivileged: z.boolean().optional(),
  monthlyIncome: optNumber,
  dependents: optInt,
  isActive: z.boolean().optional(),
  notes: optStr(5000),
});

/** Regras cross-field reaproveitadas no create e no update. */
function validateDocuments(
  data: Partial<z.infer<typeof clientObject>>,
  ctx: z.RefinementCtx,
): void {
  if (data.cpf && !isValidCpf(data.cpf)) {
    ctx.addIssue({ code: "custom", path: ["cpf"], message: "CPF inválido" });
  }
  if (data.cnpj && !isValidCnpj(data.cnpj)) {
    ctx.addIssue({ code: "custom", path: ["cnpj"], message: "CNPJ inválido" });
  }
  if (data.companyCnpj && !isValidCnpj(data.companyCnpj)) {
    ctx.addIssue({
      code: "custom",
      path: ["companyCnpj"],
      message: "CNPJ inválido",
    });
  }
  if (data.type === "PJ" && !data.cnpj) {
    ctx.addIssue({
      code: "custom",
      path: ["cnpj"],
      message: "CNPJ é obrigatório para Pessoa Jurídica",
    });
  }
}

export const createClientSchema = clientObject.superRefine(validateDocuments);
export const updateClientSchema = clientObject
  .partial()
  .superRefine(validateDocuments);

export type ClientCreateInput = z.infer<typeof createClientSchema>;
export type ClientUpdateInput = z.infer<typeof updateClientSchema>;
