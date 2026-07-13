/**
 * Validação (Zod) do módulo Atendimentos. O wizard cadastra Cliente/Processo/
 * Financeiro pelos endpoints existentes; aqui validamos apenas o registro do
 * atendimento em si (vínculos por id + respostas do checklist).
 */

import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

const optStr = (max = 2000) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

const optId = z.preprocess(
  (v) => (v === "" || v == null ? undefined : Number(v)),
  z.number().int().positive().optional(),
);

const toMoney = (v: unknown): unknown => {
  if (v === "" || v == null) return undefined;
  if (typeof v === "string") return parseMoneyInput(v);
  return v;
};

export const createAttendanceSchema = z.object({
  clientId: z.coerce.number().int().positive("Selecione o cliente"),
  area: z.string().trim().min(1, "Informe a área"),
  summary: optStr(2000),
  answers: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional(),
  estimatedValue: z.preprocess(
    toMoney,
    z.number().nonnegative("Valor inválido").optional(),
  ),
  processId: optId,
  notes: optStr(2000),
});

export type AttendanceCreateInput = z.infer<typeof createAttendanceSchema>;
