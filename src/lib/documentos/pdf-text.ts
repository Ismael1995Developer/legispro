/**
 * Texto seguro para as fontes padrão do PDF (Helvetica, Times, Courier).
 *
 * Essas fontes usam WinAnsiEncoding: acentos do português, ª, º, §, aspas
 * curvas, travessão, reticências e € saem certos (e continuam pesquisáveis).
 * Um único caractere fora desse conjunto (≤, →, ✓, emoji) faz o jsPDF trocar
 * a codificação da LINHA INTEIRA, que sai embaralhada ("R $  1 . 2 3 4").
 * Por isso todo texto passa por aqui antes de ser medido ou desenhado, no
 * PDF e na prévia (que usa a mesma medição).
 */

/** Os 27 caracteres do cp1252 entre 0x80 e 0x9F. */
const CP1252_EXTRAS = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ".split(""));

/** Trocas legíveis para símbolos comuns que a fonte não tem. */
const REPLACEMENTS: Record<string, string> = {
  "≤": "<=",
  "≥": ">=",
  "≠": "!=",
  "→": "->",
  "←": "<-",
  "⇒": "=>",
  "✓": "v",
  "✔": "v",
  "✗": "x",
  "✘": "x",
  "−": "-",
  "‐": "-",
  "‑": "-",
  "‒": "-",
  "―": "—",
  "′": "'",
  "″": '"',
  " ": " ",
  " ": " ",
  " ": " ",
  " ": " ",
};

/** Caracteres invisíveis que só atrapalham a medição. */
const INVISIBLE = /[​-‍⁠﻿­]/g;

export function isWinAnsi(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  if (code === 0x0a) return true;
  if (code >= 0x20 && code <= 0x7e) return true;
  if (code >= 0xa0 && code <= 0xff) return true;
  return CP1252_EXTRAS.has(ch);
}

/**
 * Normaliza para NFC (acento colado vindo de macOS/Word vira um caractere
 * só), troca símbolos conhecidos e substitui o resto por "?". Nunca apaga
 * letra acentuada que a fonte tem.
 */
export function toPdfSafeText(text: string): string {
  const normalized = text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .replace(INVISIBLE, "");
  let out = "";
  for (const ch of normalized) {
    if (isWinAnsi(ch)) {
      out += ch;
      continue;
    }
    const replacement = REPLACEMENTS[ch];
    if (replacement !== undefined) {
      out += replacement;
      continue;
    }
    // Letra com acento que não existe em Latin-1 (ex.: "ő"): tira o acento.
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    out += base && [...base].every(isWinAnsi) ? base : "?";
  }
  return out;
}
