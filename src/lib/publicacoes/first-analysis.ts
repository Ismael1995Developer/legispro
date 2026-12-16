/**
 * Feature-074.7: análise local de uma publicação — função pura.
 *
 * Usada pelo cartão "Analisar uma publicação" do painel, no navegador: o
 * texto não é salvo nem enviado a terceiros. Reutiliza os extratores que já
 * tratam as publicações do monitoramento (`classify`, `cnj`, `prefill`,
 * `hearing-hint`, `values`).
 *
 * Regras:
 * - Só devolve o que está no texto, sempre com o trecho de onde saiu.
 * - Nunca inventa cliente, prazo, movimentação ou conclusão jurídica.
 * - O prazo é sempre "a conferir", com a data em branco: extração não conta
 *   prazo.
 * - Texto sigiloso interrompe a análise (nada é extraído nem exibido).
 */

import { formatCnj, isValidCnj, onlyDigits } from "@/lib/processos/cnj";
import { PUBLICATION_CATEGORY_LABELS, classifyPublication } from "./classify";
import { findHearingMention } from "./hearing-hint";
import { tribunalFromCnj } from "./prefill";
import {
  RESTRICTED_CONTENT_MESSAGE,
  isRestrictedText,
  normalizeForMatch,
} from "./text";
import { type ExtractedValue, extractProcessValues } from "./values";

/** Texto sintético do exemplo (sem pessoas, processo ou tribunal reais). */
export const EXAMPLE_PUBLICATION_TEXT =
  "Vara Cível de Exemplo. Intime-se a parte autora para se manifestar sobre os documentos juntados.";

export { RESTRICTED_CONTENT_MESSAGE };

/** Limite do texto colado: uma publicação, não um processo inteiro. */
export const MAX_ANALYSIS_TEXT = 20_000;

export type AnalysisOrigin = "exemplo" | "usuario";

export const ANALYSIS_ORIGIN_LABELS: Record<AnalysisOrigin, string> = {
  exemplo: "Exemplo fictício",
  usuario: "Texto informado pelo usuário",
};

export interface Evidenced {
  value: string;
  /** Frase do texto original que contém o dado. */
  evidence: string;
}

export interface PublicationAnalysis {
  /** Texto original, sem alteração além de aparar as pontas. */
  text: string;
  restricted: boolean;
  /** CNJ com máscara, só se o dígito verificador confere. */
  cnj: Evidenced | null;
  /** Sigla pelo próprio CNJ (TJ, TRT, TRF); nulo nos demais casos. */
  tribunal: string | null;
  orgao: Evidenced | null;
  classe: Evidenced | null;
  tipoComunicacao: Evidenced | null;
  /** Categoria da classificação local; nula quando "Outra". */
  categoria: string | null;
  /** Datas citadas, cada uma com a sua frase (não são prazos). */
  datas: Evidenced[];
  audiencia: (Evidenced & { time: string | null }) | null;
  valores: ExtractedValue[];
  /** Tarefa sugerida para conferência humana; nula sem base no texto. */
  sugestao: (Evidenced & { key: TaskSuggestionKey }) | null;
}

const EMPTY: Omit<PublicationAnalysis, "text" | "restricted"> = {
  cnj: null,
  tribunal: null,
  orgao: null,
  classe: null,
  tipoComunicacao: null,
  categoria: null,
  datas: [],
  audiencia: null,
  valores: [],
  sugestao: null,
};

/** Ações de conferência: o verbo é sempre "Conferir"; nada é concluído. */
export const TASK_SUGGESTIONS = {
  documentos: "Conferir os documentos juntados",
  provas: "Conferir a especificação de provas",
  laudo: "Conferir o laudo pericial",
  calculos: "Conferir os cálculos",
  audiencia: "Conferir a audiência indicada",
} as const;

export type TaskSuggestionKey = keyof typeof TASK_SUGGESTIONS;

/** Título de uma sugestão pela chave (a URL leva só a chave, nunca texto). */
export function taskSuggestionTitle(key: unknown): string | null {
  return typeof key === "string" && Object.hasOwn(TASK_SUGGESTIONS, key)
    ? TASK_SUGGESTIONS[key as TaskSuggestionKey]
    : null;
}

const SUGGESTION_RULES: Array<[RegExp, TaskSuggestionKey]> = [
  [
    /manifest[a-z]*(-se)?\s+(sobre|acerca\s+d)\s*(os\s+)?documentos\s+juntados/,
    "documentos",
  ],
  [/especific[a-z]*\s+(as\s+)?provas/, "provas"],
  [/laudo\s+pericial/, "laudo"],
  [/calculos/, "calculos"],
  [/audiencia/, "audiencia"],
];

const ORGAO_RE =
  /\b(?:\d{1,3}[ªºa]\s+)?(?:Vara|Juizado|Turma|Câmara|Camara|Seção|Secao|Tribunal)\b[^.;\n]{0,80}/i;
const CLASSE_RE = /\bclasse\s*:\s*([^.;\n]{2,80})/i;
const CNJ_RE = /\b\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}\b/g;
const DATE_RE = /\b(\d{2})\/(\d{2})\/(\d{4})\b/g;

/** Frase do texto original que contém a posição `index`. */
function sentenceAt(text: string, index: number): string {
  const before = text.slice(0, index);
  const start =
    Math.max(
      before.lastIndexOf(". "),
      before.lastIndexOf("; "),
      before.lastIndexOf("\n"),
    ) + 1;
  const rest = text.slice(index);
  // Ponto dentro do CNJ ("0000001-15.2026...") não encerra a frase.
  const endMatch = rest.search(/[.;](?=\s|$)|\n/);
  const end = endMatch < 0 ? text.length : index + endMatch + 1;
  return text.slice(start, end).trim();
}

/** `normalizeForMatch` preserva o comprimento em texto latino comum? Não
 * sempre (NFD separa acentos). Por isso a posição é procurada de novo no
 * texto original, letra a letra, sem acento. */
function originalIndex(text: string, normalizedIndex: number): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (count >= normalizedIndex) return i;
    count += normalizeForMatch(text[i]!).length;
  }
  return text.length;
}

function tipoComunicacao(text: string, normalized: string): Evidenced | null {
  const rules: Array<[RegExp, string]> = [
    [/\bintim[a-z]*(-se)?\b/, "Intimação"],
    [/\bcit[ae]-se\b|\bcitad[ao]s?\b|\bcitacao\b/, "Citação"],
  ];
  for (const [re, value] of rules) {
    const hit = re.exec(normalized);
    if (hit) {
      return {
        value,
        evidence: sentenceAt(text, originalIndex(text, hit.index)),
      };
    }
  }
  return null;
}

export function analyzePublicationText(raw: string): PublicationAnalysis {
  const text = raw.trim().slice(0, MAX_ANALYSIS_TEXT);
  const normalized = normalizeForMatch(text);
  if (isRestrictedText(text)) {
    return { text: "", restricted: true, ...EMPTY };
  }

  let cnj: Evidenced | null = null;
  for (const hit of text.matchAll(CNJ_RE)) {
    if (isValidCnj(hit[0])) {
      cnj = {
        value: formatCnj(onlyDigits(hit[0])),
        evidence: sentenceAt(text, hit.index ?? 0),
      };
      break;
    }
  }

  const orgaoHit = ORGAO_RE.exec(text);
  const classeHit = CLASSE_RE.exec(text);

  const datas: Evidenced[] = [];
  const seen = new Set<string>();
  for (const hit of text.matchAll(DATE_RE)) {
    const [value, dd, mm] = hit;
    const day = Number(dd);
    const month = Number(mm);
    if (day < 1 || day > 31 || month < 1 || month > 12) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    datas.push({ value, evidence: sentenceAt(text, hit.index ?? 0) });
  }

  const hearing = findHearingMention(text);
  const category = classifyPublication({ text });

  let sugestao: PublicationAnalysis["sugestao"] = null;
  for (const [re, key] of SUGGESTION_RULES) {
    const hit = re.exec(normalized);
    if (hit) {
      sugestao = {
        key,
        value: TASK_SUGGESTIONS[key],
        evidence: sentenceAt(text, originalIndex(text, hit.index)),
      };
      break;
    }
  }

  return {
    text,
    restricted: false,
    cnj,
    tribunal: cnj ? tribunalFromCnj(cnj.value) : null,
    orgao: orgaoHit
      ? {
          value: orgaoHit[0].trim(),
          evidence: sentenceAt(text, orgaoHit.index),
        }
      : null,
    classe: classeHit
      ? {
          value: classeHit[1]!.trim(),
          evidence: sentenceAt(text, classeHit.index),
        }
      : null,
    tipoComunicacao: tipoComunicacao(text, normalized),
    categoria:
      category === "OUTRA" ? null : PUBLICATION_CATEGORY_LABELS[category],
    datas,
    audiencia: hearing
      ? {
          value: hearing.date.split("-").reverse().join("/"),
          time: hearing.time,
          evidence: hearing.evidence,
        }
      : null,
    valores: extractProcessValues(text),
    sugestao,
  };
}
