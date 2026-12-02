/**
 * Schemas de validação (Zod) do módulo de Processos — fonte única de verdade
 * para a API e os formulários. Campos vazios ("") viram `undefined`; o número
 * CNJ é normalizado para dígitos.
 */

import { z } from "zod";
import {
  PROCESS_STATUSES,
  PROCESS_PRIORITIES,
  HEARING_STATUSES,
  HEARING_TYPES,
} from "./types";
import { parseMoneyInput } from "@/lib/money";
import { BRAZILIAN_STATES } from "@/data/br-locations";
import { SOURCED_FIELDS } from "./field-sources";

const BRAZILIAN_STATE_CODES = new Set(
  BRAZILIAN_STATES.map((state) => state.code),
);

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

const optStr = (max = 255) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

/** UF opcional — normaliza para maiúsculas e valida contra a lista oficial
 * do IBGE (`br-locations.ts`). */
const optState = z.preprocess(
  (v) => {
    if (typeof v !== "string") return v;
    const trimmed = v.trim().toUpperCase();
    return trimmed === "" ? undefined : trimmed;
  },
  z
    .string()
    .refine((v) => BRAZILIAN_STATE_CODES.has(v), "UF inválida")
    .optional(),
);

/** Número opcional (aceita string com vírgula decimal). */
const optNumber = z.preprocess((v) => {
  if (v === "" || v == null) return undefined;
  if (typeof v === "string") return parseMoneyInput(v);
  return v;
}, z.number().nonnegative("Valor inválido").optional());

/** Id opcional (ex.: responsável): "" → undefined; senão number. */
const optId = z.preprocess(
  (v) => (v === "" || v == null ? undefined : Number(v)),
  z.number().int().positive().optional(),
);

/** Data (string) obrigatória e parseável. */
const requiredDate = (msg: string) =>
  z.preprocess(
    (v) => (v == null ? "" : v),
    z
      .string()
      .min(1, msg)
      .refine((v) => !Number.isNaN(new Date(v).getTime()), "Data inválida"),
  );

const optDate = z.preprocess(
  emptyToUndef,
  z
    .string()
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Data inválida")
    .optional(),
);

/* ----------------------------- Processo ----------------------------- */

/** Vazio ("") ou 20 dígitos — nunca um CNJ incompleto/malformado. A
 * obrigatoriedade condicional ("vazio só vale para pré-processo") é regra de
 * negócio verificada no repositório (depende do `status` efetivo, inclusive
 * em updates parciais que não re-enviam os dois campos juntos). */
const processNumberField = z.preprocess(
  (v) => (v == null ? "" : String(v).replace(/\D/g, "")),
  z
    .string()
    .refine(
      (d) => d.length === 0 || d.length === 20,
      "Número CNJ deve ter 20 dígitos",
    ),
);

const processBase = z.object({
  processNumber: processNumberField,
  internalNumber: optStr(60),
  clientId: z.coerce.number().int().positive("Selecione o cliente"),
  area: z.string().trim().min(1, "Selecione a área"),
  court: optStr(180),
  state: optState,
  district: optStr(120),
  /** Etapa 3A: sigla do tribunal e classe processual. */
  tribunal: optStr(40),
  classe: optStr(180),
  status: z.enum(PROCESS_STATUSES).optional(),
  priority: z.enum(PROCESS_PRIORITIES).optional(),
  claimValue: optNumber,
  opposingParty: optStr(180),
  /** Partes contrárias (réus) reutilizáveis vinculadas — IDs do registro. */
  adversePartyIds: z.array(z.coerce.number().int().positive()).optional(),
  /** Tags personalizadas (Configurações) vinculadas ao processo. */
  tagIds: z.array(z.coerce.number().int().positive()).optional(),
  responsibleLawyerId: optId,
  /** A5.1A: departamento responsável; omitido = sugestão do servidor. */
  departmentId: optId,
  description: optStr(5000),
  notes: optStr(5000),
});

export const createProcessSchema = processBase;

/**
 * Etapa 3A — extras do cadastro pelo CNJ, lidos à parte do processo:
 * - `lookupFields`: campos que a pessoa manteve como vieram da consulta. O
 *   servidor confere cada um contra a fonte antes de registrar a origem.
 * - `linkCommunications`: vincular as comunicações já recebidas do CNJ.
 */
export const processCnjExtrasSchema = z.object({
  lookupFields: z
    .array(z.enum(SOURCED_FIELDS))
    .max(SOURCED_FIELDS.length)
    .optional(),
  linkCommunications: z.boolean().optional(),
});
export const updateProcessSchema = processBase.partial();

/* ------------------------------ Prazo ------------------------------- */

export const createDeadlineSchema = z.object({
  title: z.string().trim().min(2, "Informe o título do prazo").max(180),
  description: optStr(2000),
  dueDate: requiredDate("Informe a data do prazo"),
  priority: z.enum(PROCESS_PRIORITIES).optional(),
  responsibleId: optId,
});

export const updateDeadlineSchema = z.object({
  title: optStr(180),
  description: optStr(2000),
  dueDate: optDate,
  priority: z.enum(PROCESS_PRIORITIES).optional(),
  responsibleId: optId,
  /** Alterna concluído/reaberto — o repositório define completedAt. */
  completed: z.boolean().optional(),
});

/* ---------------------------- Audiência ----------------------------- */

export const createHearingSchema = z.object({
  date: requiredDate("Informe a data da audiência"),
  type: z.enum(HEARING_TYPES),
  location: optStr(180),
  court: optStr(180),
  status: z.enum(HEARING_STATUSES).optional(),
  result: optStr(2000),
  notes: optStr(2000),
  responsibleId: optId,
  priority: z.enum(PROCESS_PRIORITIES).optional(),
  /** Comunicação que indicou a audiência ("Conferir e registrar"). O
   * servidor confere que é do escritório e do mesmo processo. */
  sourcePublicationId: optId,
});

/** A origem é gravada só na criação: a edição nunca troca nem apaga. */
export const updateHearingSchema = createHearingSchema
  .omit({ sourcePublicationId: true })
  .partial();

export type ProcessCreateInput = z.infer<typeof createProcessSchema>;
export type ProcessUpdateInput = z.infer<typeof updateProcessSchema>;

/**
 * Variante do update que distingue "não mexer" (`undefined`) de "limpar o
 * campo" (`null`) — usada só pelo assistente de importação em massa
 * (Configurações), quando o usuário escolhe a política "limpar células
 * vazias". `processNumber`, `clientId` e `area` são obrigatórios e por isso
 * não têm variante limpável — célula vazia neles é sempre ignorada.
 */
function emptyToNull(v: unknown): unknown {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  return v;
}

const nullableStr = (max = 255) =>
  z.preprocess(emptyToNull, z.string().trim().max(max).nullable().optional());

const nullableNumber = z.preprocess((v) => {
  const pre = emptyToNull(v);
  if (pre === undefined || pre === null) return pre;
  return typeof pre === "string" ? parseMoneyInput(pre) : pre;
}, z.number().nonnegative("Valor inválido").nullable().optional());

const nullableId = z.preprocess((v) => {
  const pre = emptyToNull(v);
  if (pre === undefined || pre === null) return pre;
  return Number(pre);
}, z.number().int().positive().nullable().optional());

const nullableState = z.preprocess(
  (v) => {
    const pre = emptyToNull(v);
    if (pre === undefined || pre === null) return pre;
    return String(pre).trim().toUpperCase();
  },
  z
    .string()
    .refine((v) => BRAZILIAN_STATE_CODES.has(v), "UF inválida")
    .nullable()
    .optional(),
);

const processNullableObject = z.object({
  // Obrigatórios: podem ser CORRIGIDOS via importação (reaproveitam a
  // validação exata do create), mas célula vazia nunca os limpa — por isso
  // ficam `undefined`-só (sem `.nullable()`), nunca `null`.
  processNumber: processBase.shape.processNumber.optional(),
  clientId: processBase.shape.clientId.optional(),
  area: processBase.shape.area.optional(),
  internalNumber: nullableStr(60),
  court: nullableStr(180),
  state: nullableState,
  district: nullableStr(120),
  status: z.enum(PROCESS_STATUSES).optional(),
  priority: z.enum(PROCESS_PRIORITIES).optional(),
  claimValue: nullableNumber,
  opposingParty: nullableStr(180),
  responsibleLawyerId: nullableId,
  description: nullableStr(5000),
  notes: nullableStr(5000),
});

export const updateProcessNullableSchema = processNullableObject.partial();

export type ProcessUpdateNullableInput = z.infer<
  typeof updateProcessNullableSchema
>;
export type DeadlineCreateInput = z.infer<typeof createDeadlineSchema>;
export type DeadlineUpdateInput = z.infer<typeof updateDeadlineSchema>;
export type HearingCreateInput = z.infer<typeof createHearingSchema>;
export type HearingUpdateInput = z.infer<typeof updateHearingSchema>;
