/**
 * Schemas de validação (Zod) do módulo Documentos — fonte única para API e
 * formulários. `variables` não vem do input: é derivado do `content` no
 * repositório (via `extractVariableKeys`).
 */

import { z } from "zod";
import { DOCUMENT_TYPES, DOCUMENT_AREAS } from "./types";

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

const optStr = (max = 255) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

const optId = z.preprocess(
  (v) => (v === "" || v == null ? undefined : Number(v)),
  z.number().int().positive().optional(),
);

const reqId = (msg: string) =>
  z.preprocess(
    (v) => (v === "" || v == null ? undefined : Number(v)),
    z.number({ message: msg }).int().positive(msg),
  );

export const createTemplateSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do modelo").max(160),
  type: z.enum(DOCUMENT_TYPES).default("outros"),
  area: z.preprocess(emptyToUndef, z.enum(DOCUMENT_AREAS).optional()),
  content: z.string().trim().min(10, "O conteúdo está muito curto"),
  category: optStr(60),
  isActive: z.boolean().optional().default(true),
});

export const updateTemplateSchema = z.object({
  name: z.preprocess(
    emptyToUndef,
    z.string().trim().min(2, "Informe o nome do modelo").max(160).optional(),
  ),
  type: z.enum(DOCUMENT_TYPES).optional(),
  area: z.preprocess(emptyToUndef, z.enum(DOCUMENT_AREAS).optional()),
  content: z.preprocess(
    emptyToUndef,
    z.string().trim().min(10, "O conteúdo está muito curto").optional(),
  ),
  category: optStr(60),
  isActive: z.boolean().optional(),
});

/** Geração de um documento a partir de um modelo + cliente (+ processo). */
export const generateDocumentSchema = z.object({
  templateId: reqId("Selecione um modelo"),
  clientId: reqId("Selecione um cliente"),
  processId: optId,
  /** Título opcional; se ausente, derivado do nome do modelo + cliente. */
  title: optStr(200),
  /** Valores manuais para variáveis sem origem em Cliente/Processo
   * (ex.: valor_honorarios). Sobrescrevem o contexto automático. */
  values: z.record(z.string(), z.string()).optional(),
});

export type TemplateCreateInput = z.infer<typeof createTemplateSchema>;
export type TemplateUpdateInput = z.infer<typeof updateTemplateSchema>;
export type GenerateDocumentInput = z.infer<typeof generateDocumentSchema>;
