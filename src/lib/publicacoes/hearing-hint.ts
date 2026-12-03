/**
 * Data/hora SUGERIDAS de audiência a partir do texto de uma publicação —
 * função pura. Só pré-preenche o formulário de audiência do processo; quem
 * grava é a pessoa, depois de conferir. Prazos NUNCA são calculados daqui.
 *
 * Uma data perto de "audiência" só conta se parecer o AGENDAMENTO: vem logo
 * depois de "para o dia", "no dia", "designada para"… ou é seguida de um
 * horário ("às 10h00"). Isso evita pegar outras datas do texto (ex.: "manifestação
 * anexada em 08/10/2026", visto em publicação real). Sem pista: null.
 *
 * O SIJ não tem audiência estruturada (docs/monitoramento-juridico/
 * SIJ-API-MATRIX.md): tudo aqui vem do texto e por isso sempre leva o trecho
 * de onde saiu (`evidence`), para a pessoa conferir antes de gravar.
 */

import { isValidDateKey } from "@/lib/datas";
import { normalizeForMatch } from "./text";

export interface HearingHint {
  date: string; // YYYY-MM-DD
  time: string | null; // HH:mm
}

/** Tipos que o formulário de audiência aceita (`HEARING_TYPES`). */
export type HearingTypeHint =
  | "Conciliação"
  | "Instrução"
  | "UNA"
  | "Julgamento";

export interface HearingMention extends HearingHint {
  /** Tipo escrito no texto entre "audiência" e a data; nulo se não houver. */
  type: HearingTypeHint | null;
  /** Trecho do texto original que contém a indicação. */
  evidence: string;
}

const DATE_RE = /(\d{2})\/(\d{2})\/(\d{4})/g;
const TIME_RE =
  /^\s*(?:,\s*)?(?:as|a\s+partir\s+das|pelas)\s*(\d{1,2})\s*(?:h|:)\s*(\d{2})?/;
/** Pista de agendamento imediatamente antes da data. */
const CUE_RE =
  /(?:para\s+o\s+dia|no\s+dia|do\s+dia|para\s+o\s+proximo\s+dia|(?:designad|redesignad|marcad|agendad|remarcad)[ao]s?\s+(?:para\s+)?(?:o\s+dia\s+)?|para|dia)\s*$/;

/** Só o que o texto diz com todas as letras; nada de inferir pelo rito. */
const TYPE_RULES: Array<[HearingTypeHint, RegExp]> = [
  ["Conciliação", /\bconciliac/],
  ["Instrução", /\binstruc/],
  ["UNA", /\buna\b/],
  ["Julgamento", /\bjulgamento\b/],
];

const EVIDENCE_BEFORE = 60;
const EVIDENCE_AFTER = 80;

function detectType(segment: string): HearingTypeHint | null {
  const found = TYPE_RULES.filter(([, re]) => re.test(segment));
  // Dois tipos no mesmo trecho (ex.: "instrução e julgamento"): a pessoa escolhe.
  return found.length === 1 ? found[0][0] : null;
}

/** Trecho do texto ORIGINAL (com acentos). `normalizeForMatch` mantém as
 * posições em texto composto (NFC); se não mantiver, usa o normalizado. */
function evidenceOf(
  original: string,
  normalized: string,
  start: number,
  end: number,
): string {
  const source = original.length === normalized.length ? original : normalized;
  const from = Math.max(0, start - EVIDENCE_BEFORE);
  const to = Math.min(source.length, end + EVIDENCE_AFTER);
  const body = source.slice(from, to).replace(/\s+/g, " ").trim();
  return `${from > 0 ? "…" : ""}${body}${to < source.length ? "…" : ""}`;
}

export function findHearingMention(text: string): HearingMention | null {
  const normalized = normalizeForMatch(text);
  let from = normalized.indexOf("audiencia");
  while (from >= 0) {
    const window = normalized.slice(from, from + 200);
    for (const match of window.matchAll(DATE_RE)) {
      const [, dd, mm, yyyy] = match;
      // Dia que não existe no calendário (31/02, 45/13) nunca vira sugestão.
      if (!isValidDateKey(`${yyyy}-${mm}-${dd}`)) continue;
      const index = match.index ?? 0;
      const before = window.slice(Math.max(0, index - 40), index);
      const after = window.slice(
        index + match[0].length,
        index + match[0].length + 30,
      );
      const time = TIME_RE.exec(after);
      if (!CUE_RE.test(before) && !time) continue;
      const hour = time ? Number(time[1]) : null;
      const minute = time?.[2] ? Number(time[2]) : 0;
      const matchEnd =
        from + index + match[0].length + (time ? time[0].length : 0);
      return {
        date: `${yyyy}-${mm}-${dd}`,
        time:
          hour !== null && hour <= 23 && minute <= 59
            ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
            : null,
        type: detectType(window.slice(0, index)),
        evidence: evidenceOf(text, normalized, from, matchEnd),
      };
    }
    from = normalized.indexOf("audiencia", from + 1);
  }
  return null;
}

export function extractHearingHint(text: string): HearingHint | null {
  const mention = findHearingMention(text);
  return mention ? { date: mention.date, time: mention.time } : null;
}
