/**
 * Opções tipográficas para geração de PDF de documentos.
 * Bloco reutilizável: usado no DocumentGenerator (gerar documento) e
 * pode ser plugado em outros geradores de PDF do painel.
 *
 * Persistido em localStorage (`lf_doc_format`) para lembrar a preferência
 * do usuário entre sessões, e gravado no snapshot de cada documento gerado
 * (o PDF baixado depois sai com a mesma formatação).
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
    return normalizeFormat(JSON.parse(raw));
  } catch {
    return DEFAULT_FORMAT;
  }
}

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.min(max, Math.max(min, v))
    : fallback;

/**
 * Valor de localStorage, de snapshot ou de requisição → opções válidas.
 * Campo ausente ou fora da faixa volta ao padrão (a margem lateral antiga,
 * `sideMargin`, é ignorada: margens agora são da identidade visual).
 */
export function normalizeFormat(value: unknown): DocumentFormatOptions {
  const v =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const d = DEFAULT_FORMAT;
  return {
    fontFamily: FONT_OPTIONS.some((o) => o.value === v.fontFamily)
      ? (v.fontFamily as PdfFontFamily)
      : d.fontFamily,
    bodyFontSize: clamp(v.bodyFontSize, 8, 18, d.bodyFontSize),
    titleFontSize: clamp(v.titleFontSize, 10, 28, d.titleFontSize),
    lineHeight: clamp(v.lineHeight, 1, 2.5, d.lineHeight),
    paragraphSpacing: clamp(v.paragraphSpacing, 0, 3, d.paragraphSpacing),
    textAlign: ALIGN_OPTIONS.some((o) => o.value === v.textAlign)
      ? (v.textAlign as TextAlign)
      : d.textAlign,
    firstLineIndent: clamp(v.firstLineIndent, 0, 60, d.firstLineIndent),
    boldTitle: typeof v.boldTitle === "boolean" ? v.boldTitle : d.boldTitle,
  };
}

export function saveFormatOptions(opts: DocumentFormatOptions): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(opts));
  } catch {}
}
