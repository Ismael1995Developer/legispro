/**
 * Utilitários de texto das publicações judiciais — compartilhados entre o
 * DJEN (consulta ao vivo) e o SIJ (importação persistida). Funções puras.
 */

/** Remove HTML e colapsa espaços. O SIJ já manda texto puro; o DJEN não. */
export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Minúsculas e sem acentos — base para casar palavras-chave. */
export function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export type PublicationContentKind =
  "PUBLICACAO" | "INTIMACAO" | "MOVIMENTACAO";

/** Tipo de conteúdo a partir do `tipoComunicacao`. */
export function contentKind(tipo: string): PublicationContentKind {
  const normalized = normalizeForMatch(tipo);
  if (normalized.includes("intim")) return "INTIMACAO";
  if (normalized.includes("moviment")) return "MOVIMENTACAO";
  return "PUBLICACAO";
}

/**
 * Corrige a caixa inconsistente que alguns tribunais mandam na classe
 * processual (ex.: "AçãO TRABALHISTA - RITO SUMARíSSIMO"): se a maior parte
 * das letras ASCII é maiúscula, devolve tudo em maiúsculas.
 */
export function normalizeUpperish(value: string): string {
  const letters = value.replace(/[^A-Za-z]/g, "");
  if (!letters) return value;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  return upper / letters.length >= 0.8
    ? value.toLocaleUpperCase("pt-BR")
    : value;
}

/** Feature-074: mensagem única para comunicação sob sigilo. */
export const RESTRICTED_CONTENT_MESSAGE =
  "Conteúdo restrito. Consulte o tribunal com seu acesso autorizado.";

const RESTRICTED_TEXT_RE =
  /processo\s+sigiloso|segredo\s+de\s+justica|(tramita|corre)\s+(em|sob)\s+sigilo|sob\s+sigilo/;

/** Texto que indica sigilo: não se mostra nem se extrai nada dele. */
export function isRestrictedText(text: string): boolean {
  return RESTRICTED_TEXT_RE.test(normalizeForMatch(text));
}
