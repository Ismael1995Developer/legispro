/**
 * Listas configuráveis do sistema (Configurações — admin). Categorias
 * financeiras, formas de pagamento, áreas de atuação e tipos de documento
 * editáveis no painel, armazenadas em `SystemOption`.
 */

export const OPTION_KINDS = [
  "financial_category",
  "payment_method",
  "area",
  "document_type",
] as const;

export type OptionKind = (typeof OPTION_KINDS)[number];

export const OPTION_KIND_LABELS: Record<OptionKind, string> = {
  financial_category: "Categorias financeiras",
  payment_method: "Formas de pagamento",
  area: "Áreas de atuação",
  document_type: "Tipos de documento",
};

export function isOptionKind(v: string): v is OptionKind {
  return (OPTION_KINDS as readonly string[]).includes(v);
}

export interface OptionDTO {
  id: number;
  kind: string;
  value: string;
  label: string;
  sortOrder: number;
  active: boolean;
}

/** Gera uma chave técnica (slug) a partir de um rótulo. */
export function slugifyOption(label: string): string {
  return (
    label
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 50) || "opcao"
  );
}
