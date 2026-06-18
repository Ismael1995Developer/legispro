/**
 * Tipos do módulo Documentos (ERP — Fase F). Gerador de documentos a partir de
 * modelos com placeholders `{{variavel}}` substituídos por dados de
 * cliente/processo/escritório.
 */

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
  | "escritorio"
  | "sistema";

/** Definição de uma variável disponível para os modelos. */
export interface DocumentVariable {
  key: string;
  label: string;
  description: string;
  category: VariableCategory;
  example: string;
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
