/**
 * Rótulos (PT-BR) e cores para a UI do módulo Documentos.
 */

import type { DocumentType } from "./types";

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  contrato: "Contrato",
  procuracao: "Procuração",
  declaracao: "Declaração",
  outros: "Outros",
};

export const DOCUMENT_TYPE_BADGE: Record<DocumentType, string> = {
  contrato: "bg-indigo-100 text-indigo-700",
  procuracao: "bg-sky-100 text-sky-700",
  declaracao: "bg-amber-100 text-amber-700",
  outros: "bg-gray-100 text-gray-600",
};

export const AREA_LABELS: Record<string, string> = {
  trabalhista: "Trabalhista",
  civil: "Cível",
  familia: "Família",
  criminal: "Criminal",
  previdenciario: "Previdenciário",
  empresarial: "Empresarial",
  outros: "Outros",
};

export const MARITAL_STATUS_LABELS: Record<string, string> = {
  solteiro: "Solteiro(a)",
  casado: "Casado(a)",
  divorciado: "Divorciado(a)",
  viuvo: "Viúvo(a)",
  uniao_estavel: "União estável",
};
