/**
 * Snapshot de diagramação de um documento gerado, guardado em
 * `GeneratedDocument.data` ao lado dos valores das variáveis.
 *
 * Guarda a identidade visual e a formatação escolhidas NA EMISSÃO (com a
 * personalização daquele documento) e o texto do timbrado (nome, OAB,
 * contato). Baixar o PDF de novo depois reproduz o mesmo documento, mesmo
 * que o escritório mude o padrão. O conteúdo jurídico já é imutável
 * (`content`); o logotipo não é copiado por documento (pesaria na cota) —
 * vale o logotipo atual do escritório, se a emissão o usava.
 *
 * Documentos anteriores a este snapshot não têm a chave: usam o padrão atual
 * do escritório, sem tocar no texto gravado.
 */
import { normalizeBranding, type DocumentBranding } from "./branding";
import { normalizeFormat, type DocumentFormatOptions } from "./format-options";
import { parseStoredIdentity, type OfficeIdentity } from "./identidade";

/** `$` não casa com `{{\w+}}`: nunca colide com uma variável. */
export const LAYOUT_SNAPSHOT_KEY = "$layout";

export interface DocumentLayoutSnapshot {
  branding: DocumentBranding;
  format: DocumentFormatOptions;
  /** Texto do timbrado (cabeçalho e rodapé) usado na emissão. */
  identity: OfficeIdentity;
}

export function readLayoutSnapshot(
  data: unknown,
): DocumentLayoutSnapshot | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const raw = (data as Record<string, unknown>)[LAYOUT_SNAPSHOT_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const snap = raw as Record<string, unknown>;
  return {
    branding: normalizeBranding(snap.branding),
    format: normalizeFormat(snap.format),
    identity: parseStoredIdentity(snap.identity),
  };
}
