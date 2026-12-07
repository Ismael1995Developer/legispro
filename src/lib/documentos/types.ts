/**
 * Tipos do módulo Documentos (ERP — Fase F). Gerador de documentos a partir de
 * modelos com placeholders `{{variavel}}` substituídos por dados de
 * cliente/processo/escritório.
 */

import type { DocumentBranding } from "./branding";
import type { DocumentFormatOptions } from "./format-options";
import type { OfficeIdentity } from "./identidade";

/** Finalidade do documento. */
export const DOCUMENT_TYPES = [
  "contrato",
  "procuracao",
  "declaracao",
  "outros",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Áreas jurídicas (alinhadas ao módulo de Processos). */
export const DOCUMENT_AREAS = [
  "trabalhista",
  "civil",
  "familia",
  "criminal",
  "previdenciario",
  "empresarial",
  "outros",
] as const;
export type DocumentArea = (typeof DOCUMENT_AREAS)[number];

/** Categoria de uma variável (de onde o valor vem). */
export type VariableCategory =
  | "cliente"
  | "processo"
  | "honorarios"
  | "advogado"
  | "escritorio"
  | "sistema";

/**
 * Obrigatoriedade de uma variável quando ela aparece no modelo:
 * - `required`: sem valor, o documento não pode ser emitido;
 * - `optional`: sem valor, sai uma linha em branco para preencher à mão;
 * - `required_pf` / `required_pj`: obrigatória só para cliente pessoa
 *   física / jurídica (CPF e CNPJ), opcional no outro caso.
 */
export type VariableRequirement =
  | "required"
  | "optional"
  | "required_pf"
  | "required_pj";

/** Definição de uma variável disponível para os modelos. */
export interface DocumentVariable {
  key: string;
  label: string;
  description: string;
  category: VariableCategory;
  example: string;
  requirement: VariableRequirement;
  /** Sem origem em cadastro: sempre preenchida no gerador. */
  manualOnly?: boolean;
}

/* ---------- DTOs de modelos (DocumentTemplate) ---------- */

export interface TemplateDTO {
  id: number;
  name: string;
  type: DocumentType;
  area: string | null;
  content: string;
  variables: string[];
  category: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateListFilters {
  q?: string;
  type?: DocumentType;
  area?: string;
  onlyActive?: boolean;
  page?: number;
}

export interface TemplateListResult {
  total: number;
  page: number;
  pageSize: number;
  templates: TemplateDTO[];
}

/* ---------- DTOs de documentos gerados (GeneratedDocument) ---------- */

/** Diagramação gravada na emissão (ver `snapshot.ts`). */
export interface GeneratedDocLayoutDTO {
  branding: DocumentBranding;
  format: DocumentFormatOptions;
  identity: OfficeIdentity;
}

export interface GeneratedDocDTO {
  id: number;
  title: string;
  type: DocumentType;
  content: string;
  templateId: number | null;
  clientId: number | null;
  processId: number | null;
  clientName: string | null;
  processNumber: string | null;
  /** `null` em documentos anteriores ao snapshot de diagramação. */
  layout: GeneratedDocLayoutDTO | null;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedDocListFilters {
  clientId?: number;
  processId?: number;
  type?: DocumentType;
  page?: number;
}

export interface GeneratedDocListResult {
  total: number;
  page: number;
  pageSize: number;
  documents: GeneratedDocDTO[];
}
