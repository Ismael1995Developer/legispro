/**
 * Opções tipográficas para geração de PDF de documentos.
 * Bloco reutilizável: usado no DocumentGenerator (gerar documento) e
 * pode ser plugado em outros geradores de PDF do painel.
 *
 * Persistido em localStorage (`lf_doc_format`) para lembrar a preferência
 * do usuário entre sessões.
 */

export type PdfFontFamily = "helvetica" | "times" | "courier";
export type TextAlign = "left" | "justify" | "center";

export interface DocumentFormatOptions {
  /** Família da fonte (jsPDF nativa). */
  fontFamily: PdfFontFamily;
  /** Tamanho do corpo (pt). */
  bodyFontSize: number;
  /** Tamanho do título (pt). */
  titleFontSize: number;
  /** Altura de linha relativa ao tamanho da fonte (1.0 = simples, 1.5 = 1½). */
  lineHeight: number;
  /** Espaço extra entre parágrafos, em "linhas" (0 = uma linha em branco). */
  paragraphSpacing: number;
  /** Margem lateral (pt). */
  sideMargin: number;
  /** Alinhamento do corpo. */
  textAlign: TextAlign;
  /** Indentação da primeira linha do parágrafo (pt). */
  firstLineIndent: number;
  /** Aplica negrito no título. */
  boldTitle: boolean;
}

export const DEFAULT_FORMAT: DocumentFormatOptions = {
  fontFamily: "helvetica",
  bodyFontSize: 11,
  titleFontSize: 13,
  lineHeight: 1.45,
  paragraphSpacing: 0.5,
  sideMargin: 64,
  textAlign: "justify",
  firstLineIndent: 0,
  boldTitle: true,
};

export const FONT_OPTIONS: { value: PdfFontFamily; label: string }[] = [
  { value: "helvetica", label: "Helvetica (sans-serif)" },
  { value: "times", label: "Times (serif)" },
  { value: "courier", label: "Courier (monoespaçada)" },
];

export const ALIGN_OPTIONS: { value: TextAlign; label: string }[] = [
  { value: "left", label: "Alinhar à esquerda" },
  { value: "justify", label: "Justificado" },
  { value: "center", label: "Centralizado" },
];

const STORAGE_KEY = "lf_doc_format";

export function loadFormatOptions(): DocumentFormatOptions {
  if (typeof window === "undefined") return DEFAULT_FORMAT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FORMAT;
    const parsed = JSON.parse(raw) as Partial<DocumentFormatOptions>;
    return { ...DEFAULT_FORMAT, ...parsed };
  } catch {
    return DEFAULT_FORMAT;
  }
}

export function saveFormatOptions(opts: DocumentFormatOptions): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(opts));
  } catch {}
}
