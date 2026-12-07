/**
 * Logotipo do escritório: limites, leitura de dimensões pelos bytes e encaixe
 * proporcional. Módulo puro (servidor e navegador). A checagem do tipo REAL
 * (magic bytes) e a decodificação de prova ficam no servidor, em
 * `branding-repository.ts`.
 *
 * Só PNG e JPEG: são os formatos que o jsPDF desenha sem conversão. SVG fica
 * de fora de propósito (pode carregar script e referência externa), assim
 * como qualquer URL: o arquivo é enviado e guardado no banco do escritório.
 */

export const LOGO_MIME_TYPES = ["image/png", "image/jpeg"] as const;
export type LogoMimeType = (typeof LOGO_MIME_TYPES)[number];

/** Teto do arquivo enviado. Um logotipo não precisa de mais que isso. */
export const LOGO_MAX_BYTES = 1024 * 1024;
/** Lado mínimo: abaixo disso o logotipo fica borrado no papel. */
export const LOGO_MIN_SIDE = 32;
/** Lado máximo: acima disso só pesa, sem ganho de nitidez impressa. */
export const LOGO_MAX_SIDE = 4000;
/** Teto de pixels: barra imagem "bomba" que explode ao decodificar. */
export const LOGO_MAX_PIXELS = 12_000_000;
/** Proporção máxima (largura/altura ou altura/largura). */
export const LOGO_MAX_ASPECT = 8;

/** Setting com o logotipo (JSON de `StoredLogo`). */
export const LOGO_SETTING_KEY = "documentos.logo";

export interface StoredLogo {
  mime: LogoMimeType;
  /** Conteúdo em base64, sem o prefixo `data:`. */
  base64: string;
  width: number;
  height: number;
}

/** Logotipo pronto para a prévia e o PDF. */
export interface LogoAsset {
  dataUrl: string;
  mime: LogoMimeType;
  width: number;
  height: number;
}

export function parseStoredLogo(
  value: string | null | undefined,
): StoredLogo | null {
  if (!value) return null;
  try {
    const data = JSON.parse(value) as Partial<StoredLogo>;
    if (
      !LOGO_MIME_TYPES.includes(data.mime as LogoMimeType) ||
      typeof data.base64 !== "string" ||
      data.base64.length === 0 ||
      !/^[A-Za-z0-9+/]+=*$/.test(data.base64) ||
      !Number.isFinite(data.width) ||
      !Number.isFinite(data.height) ||
      (data.width as number) <= 0 ||
      (data.height as number) <= 0
    ) {
      return null;
    }
    return {
      mime: data.mime as LogoMimeType,
      base64: data.base64,
      width: data.width as number,
      height: data.height as number,
    };
  } catch {
    return null;
  }
}

export function toLogoAsset(logo: StoredLogo): LogoAsset {
  return {
    dataUrl: `data:${logo.mime};base64,${logo.base64}`,
    mime: logo.mime,
    width: logo.width,
    height: logo.height,
  };
}

/** Cabe a imagem numa caixa sem distorcer e sem ampliar além de 1:1 em pt. */
export function fitInBox(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0 || maxWidth <= 0 || maxHeight <= 0) {
    return { width: 0, height: 0 };
  }
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}

/** Largura e altura de um PNG ou JPEG pelos bytes. Desconhecido → null. */
export function imageSize(
  bytes: Uint8Array,
): { width: number; height: number } | null {
  // PNG: assinatura de 8 bytes + chunk IHDR (largura/altura big-endian).
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[12] === 0x49 && // I
    bytes[13] === 0x48 && // H
    bytes[14] === 0x44 && // D
    bytes[15] === 0x52 // R
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  // JPEG: percorre os segmentos até um SOF (C0–CF, menos C4/C8/CC).
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1];
      if (marker === 0xff) {
        i += 1; // preenchimento
        continue;
      }
      const length = (bytes[i + 2] << 8) | bytes[i + 3];
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        const height = (bytes[i + 5] << 8) | bytes[i + 6];
        const width = (bytes[i + 7] << 8) | bytes[i + 8];
        return width > 0 && height > 0 ? { width, height } : null;
      }
      if (length < 2) return null;
      i += 2 + length;
    }
  }
  return null;
}

export type LogoDimensionProblem =
  | "too-small"
  | "too-large"
  | "too-many-pixels"
  | "aspect";

/** Confere as dimensões. `null` = ok. */
export function checkLogoDimensions(size: {
  width: number;
  height: number;
}): LogoDimensionProblem | null {
  const { width, height } = size;
  if (width < LOGO_MIN_SIDE || height < LOGO_MIN_SIDE) return "too-small";
  if (width > LOGO_MAX_SIDE || height > LOGO_MAX_SIDE) return "too-large";
  if (width * height > LOGO_MAX_PIXELS) return "too-many-pixels";
  const ratio = Math.max(width / height, height / width);
  if (ratio > LOGO_MAX_ASPECT) return "aspect";
  return null;
}

export const LOGO_DIMENSION_MESSAGES: Record<LogoDimensionProblem, string> = {
  "too-small": `A imagem é pequena demais (mínimo ${LOGO_MIN_SIDE} px de cada lado).`,
  "too-large": `A imagem passa de ${LOGO_MAX_SIDE} px. Reduza e envie de novo.`,
  "too-many-pixels": "A imagem tem pixels demais. Reduza e envie de novo.",
  aspect: `Proporção fora do comum (mais de ${LOGO_MAX_ASPECT}:1). Use um logotipo menos alongado.`,
};
