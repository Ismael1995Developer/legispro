/**
 * Identidade VISUAL dos documentos do escritório: logotipo (tamanho e
 * alinhamento), cabeçalho, rodapé, marca-d'água opcional e margens.
 *
 * - Padrão do escritório: `Setting` `documentos.identidade-visual` (JSON) +
 *   logotipo em `documentos.logo` (ver `logo-image.ts`).
 * - Personalização por documento: o gerador parte do padrão, a pessoa ajusta
 *   e o resultado vai no snapshot do documento gerado. O padrão do escritório
 *   nunca é alterado por isso.
 *
 * Sem logotipo configurado o documento sai limpo: nada de imagem, e muito
 * menos o logotipo do LegisPro (que foi o defeito original: ele era esticado
 * na página A4 inteira, atrás do texto).
 *
 * Módulo puro: roda no servidor e no navegador.
 */
import { z } from "zod";

export const LOGO_ALIGNS = ["left", "center", "right"] as const;
export type LogoAlign = (typeof LOGO_ALIGNS)[number];

export const LOGO_SIZES = ["pequeno", "medio", "grande"] as const;
export type LogoSize = (typeof LOGO_SIZES)[number];

/** Altura máxima do logotipo no cabeçalho, em pt. A largura acompanha. */
export const LOGO_MAX_HEIGHT_PT: Record<LogoSize, number> = {
  pequeno: 32,
  medio: 46,
  grande: 64,
};

/** Fração máxima da largura útil que o logotipo pode ocupar. */
export const LOGO_MAX_WIDTH_RATIO = 0.42;

export const MARGIN_MIN_MM = 10;
export const MARGIN_MAX_MM = 45;
export const WATERMARK_OPACITY_MIN = 0.03;
export const WATERMARK_OPACITY_MAX = 0.15;

export interface DocumentMargins {
  /** Milímetros. */
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface DocumentBranding {
  /** Usa o logotipo do escritório (se houver um configurado). */
  showLogo: boolean;
  logoAlign: LogoAlign;
  logoSize: LogoSize;
  header: {
    /** Nome do escritório no cabeçalho. */
    showOfficeName: boolean;
    /** Linha com advogado(a), OAB e CNPJ. */
    showDetails: boolean;
    /** Repete o cabeçalho em todas as páginas (senão, só na primeira). */
    allPages: boolean;
  };
  footer: {
    /** Endereço, telefone e e-mail do escritório. */
    showContact: boolean;
    /** "Página n de N" quando há mais de uma página. */
    showPageNumbers: boolean;
  };
  watermark: {
    /** Desligada por padrão. Usa o logotipo DO ESCRITÓRIO, nunca o do LegisPro. */
    enabled: boolean;
    opacity: number;
  };
  margins: DocumentMargins;
}

export const DEFAULT_BRANDING: DocumentBranding = {
  showLogo: true,
  logoAlign: "left",
  logoSize: "medio",
  header: { showOfficeName: true, showDetails: true, allPages: true },
  footer: { showContact: true, showPageNumbers: true },
  watermark: { enabled: false, opacity: 0.06 },
  margins: { top: 20, bottom: 18, left: 25, right: 20 },
};

const margin = z.coerce.number().min(MARGIN_MIN_MM).max(MARGIN_MAX_MM);

export const documentBrandingSchema = z.object({
  showLogo: z.boolean(),
  logoAlign: z.enum(LOGO_ALIGNS),
  logoSize: z.enum(LOGO_SIZES),
  header: z.object({
    showOfficeName: z.boolean(),
    showDetails: z.boolean(),
    allPages: z.boolean(),
  }),
  footer: z.object({
    showContact: z.boolean(),
    showPageNumbers: z.boolean(),
  }),
  watermark: z.object({
    enabled: z.boolean(),
    opacity: z.coerce
      .number()
      .min(WATERMARK_OPACITY_MIN)
      .max(WATERMARK_OPACITY_MAX),
  }),
  margins: z.object({
    top: margin,
    bottom: margin,
    left: margin,
    right: margin,
  }),
});

/** Setting com a identidade visual padrão do escritório. */
export const BRANDING_SETTING_KEY = "documentos.identidade-visual";

const bool = (v: unknown, fallback: boolean) =>
  typeof v === "boolean" ? v : fallback;

const clampNumber = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.min(max, Math.max(min, v))
    : fallback;

const oneOf = <T extends string>(
  v: unknown,
  options: readonly T[],
  fallback: T,
): T => (options.includes(v as T) ? (v as T) : fallback);

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};

/**
 * Lê qualquer coisa (JSON gravado, snapshot antigo, corpo de requisição já
 * validado) e devolve uma identidade visual completa. Campo ausente ou
 * inválido volta ao padrão: um valor velho nunca derruba a geração.
 */
export function normalizeBranding(
  value: unknown,
  base: DocumentBranding = DEFAULT_BRANDING,
): DocumentBranding {
  const v = obj(value);
  const header = obj(v.header);
  const footer = obj(v.footer);
  const watermark = obj(v.watermark);
  const margins = obj(v.margins);
  const mm = (x: unknown, fallback: number) =>
    clampNumber(x, MARGIN_MIN_MM, MARGIN_MAX_MM, fallback);
  return {
    showLogo: bool(v.showLogo, base.showLogo),
    logoAlign: oneOf(v.logoAlign, LOGO_ALIGNS, base.logoAlign),
    logoSize: oneOf(v.logoSize, LOGO_SIZES, base.logoSize),
    header: {
      showOfficeName: bool(header.showOfficeName, base.header.showOfficeName),
      showDetails: bool(header.showDetails, base.header.showDetails),
      allPages: bool(header.allPages, base.header.allPages),
    },
    footer: {
      showContact: bool(footer.showContact, base.footer.showContact),
      showPageNumbers: bool(
        footer.showPageNumbers,
        base.footer.showPageNumbers,
      ),
    },
    watermark: {
      enabled: bool(watermark.enabled, base.watermark.enabled),
      opacity: clampNumber(
        watermark.opacity,
        WATERMARK_OPACITY_MIN,
        WATERMARK_OPACITY_MAX,
        base.watermark.opacity,
      ),
    },
    margins: {
      top: mm(margins.top, base.margins.top),
      bottom: mm(margins.bottom, base.margins.bottom),
      left: mm(margins.left, base.margins.left),
      right: mm(margins.right, base.margins.right),
    },
  };
}

export function parseStoredBranding(
  value: string | null | undefined,
): DocumentBranding {
  if (!value) return DEFAULT_BRANDING;
  try {
    return normalizeBranding(JSON.parse(value));
  } catch {
    return DEFAULT_BRANDING;
  }
}

export const LOGO_ALIGN_LABELS: Record<LogoAlign, string> = {
  left: "Esquerda",
  center: "Centro",
  right: "Direita",
};

export const LOGO_SIZE_LABELS: Record<LogoSize, string> = {
  pequeno: "Pequeno",
  medio: "Médio",
  grande: "Grande",
};

/** 1 mm em pontos tipográficos (PDF). */
export const MM_TO_PT = 72 / 25.4;
