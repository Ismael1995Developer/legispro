/**
 * Schemas de validação (Zod) do módulo Documentos — fonte única para API e
 * formulários. `variables` não vem do input: é derivado do `content` no
 * repositório (via `extractVariableKeys`).
 */

import { z } from "zod";
import { documentBrandingSchema } from "./branding";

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
  type: z.string().trim().min(1).default("outros"),
  area: z.preprocess(emptyToUndef, z.string().trim().optional()),
  content: z.string().trim().min(10, "O conteúdo está muito curto"),
  category: optStr(60),
  isActive: z.boolean().optional().default(true),
});

export const updateTemplateSchema = z.object({
  name: z.preprocess(
    emptyToUndef,
    z.string().trim().min(2, "Informe o nome do modelo").max(160).optional(),
  ),
  type: z.string().trim().min(1).optional(),
  area: z.preprocess(emptyToUndef, z.string().trim().optional()),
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
  /** Valores revisados/completados no gerador. Sobrescrevem o cadastro
   * só neste documento (o cadastro não muda). */
  values: z.record(z.string(), z.string().max(2000)).optional(),
  /** Advogado(a) que assina: chave de `listLawyerOptions`
   * (`usuario:<id>` ou `oab:<id>`), conferida de novo no servidor. */
  lawyerKey: z
    .string()
    .trim()
    .regex(/^(usuario|oab):\d{1,10}$/, "Advogado(a) inválido(a).")
    .optional(),
  /** Identidade visual deste documento (parte do padrão do escritório). */
  branding: documentBrandingSchema.optional(),
  /** Formatação tipográfica deste documento (normalizada no repositório). */
  format: z.record(z.string(), z.unknown()).optional(),
});

export type TemplateCreateInput = z.infer<typeof createTemplateSchema>;
export type TemplateUpdateInput = z.infer<typeof updateTemplateSchema>;
export type GenerateDocumentInput = z.infer<typeof generateDocumentSchema>;
