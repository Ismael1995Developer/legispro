/**
 * Etapa 3A — origem dos campos do processo (`Process.fieldSources`).
 *
 * Um campo aparece no mapa só quando o valor gravado veio das informações
 * processuais já recebidas pelo escritório (ou do próprio número CNJ) e foi
 * conferido pela pessoa no cadastro. Campo fora do mapa = digitado (manual).
 * Editar um campo com origem remove a origem dele: o valor passa a ser manual.
 *
 * Funções puras; quem grava é o repositório de processos.
 */

/** Campos do processo que podem ter origem registrada. */
export const SOURCED_FIELDS = [
  "tribunal",
  "court",
  "classe",
  "state",
  "area",
  "claimValue",
] as const;
export type SourcedField = (typeof SOURCED_FIELDS)[number];

/**
 * - `MONITORAMENTO`: comunicação já recebida pelo escritório no Monitoramento
 *   jurídico (`CourtPublication`; o fornecedor fica em `provedor`).
 * - `NUMERO_CNJ`: derivado da estrutura do número (segmento e tribunal).
 */
export type FieldOrigin = "MONITORAMENTO" | "NUMERO_CNJ";

export interface FieldSource {
  origem: FieldOrigin;
  /** Nome técnico da fonte (ex.: "SIJ"). Nunca exibido ao cliente. */
  provedor?: string;
  /** Comunicação de onde o valor saiu. */
  publicacaoId?: number;
  /** Data de disponibilização da comunicação (YYYY-MM-DD). */
  disponibilizadaEm?: string;
  /** Quando o valor foi gravado no processo (ISO). */
  registradoEm: string;
}

export type FieldSources = Partial<Record<SourcedField, FieldSource>>;

const ORIGINS = new Set<FieldOrigin>(["MONITORAMENTO", "NUMERO_CNJ"]);

/** Lê o JSON do banco com cuidado: entrada fora do formato é ignorada. */
export function parseFieldSources(json: unknown): FieldSources {
  if (!json || typeof json !== "object" || Array.isArray(json)) return {};
  const out: FieldSources = {};
  for (const field of SOURCED_FIELDS) {
    const raw = (json as Record<string, unknown>)[field];
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as Record<string, unknown>;
    if (!ORIGINS.has(entry.origem as FieldOrigin)) continue;
    if (typeof entry.registradoEm !== "string") continue;
    out[field] = {
      origem: entry.origem as FieldOrigin,
      registradoEm: entry.registradoEm,
      ...(typeof entry.provedor === "string"
        ? { provedor: entry.provedor }
        : {}),
      ...(typeof entry.publicacaoId === "number"
        ? { publicacaoId: entry.publicacaoId }
        : {}),
      ...(typeof entry.disponibilizadaEm === "string"
        ? { disponibilizadaEm: entry.disponibilizadaEm }
        : {}),
    };
  }
  return out;
}

/** Forma comparável de um valor de campo ("" e nulo são o mesmo vazio). */
export function comparableFieldValue(
  field: SourcedField,
  value: unknown,
): string {
  if (value === null || value === undefined) return "";
  if (field === "claimValue") {
    const n =
      typeof value === "number"
        ? value
        : typeof value === "object" && value !== null && "toString" in value
          ? Number(String(value))
          : Number(value);
    return Number.isFinite(n) ? n.toFixed(2) : "";
  }
  const text = String(value).trim();
  return field === "state" || field === "tribunal" ? text.toUpperCase() : text;
}

/**
 * Origens que continuam valendo depois de uma edição: o campo enviado com
 * valor diferente do gravado perde a origem. Devolve `null` quando nada
 * mudou no mapa (o chamador não precisa regravar).
 */
export function keepUnchangedSources(
  current: FieldSources,
  stored: Partial<Record<SourcedField, unknown>>,
  incoming: Partial<Record<SourcedField, unknown>>,
): FieldSources | null {
  let changed = false;
  const next: FieldSources = { ...current };
  for (const field of SOURCED_FIELDS) {
    if (!next[field] || !(field in incoming)) continue;
    if (incoming[field] === undefined) continue;
    if (
      comparableFieldValue(field, incoming[field]) !==
      comparableFieldValue(field, stored[field])
    ) {
      delete next[field];
      changed = true;
    }
  }
  return changed ? next : null;
}

/** Rótulo do campo nas telas. */
export const SOURCED_FIELD_LABELS: Record<SourcedField, string> = {
  tribunal: "Tribunal",
  court: "Órgão julgador",
  classe: "Classe processual",
  state: "Estado (UF)",
  area: "Área",
  claimValue: "Valor da causa",
};

/**
 * Origem em linguagem do cliente (Etapa 2): o fornecedor não aparece.
 * `formatDay` recebe "YYYY-MM-DD" e devolve a data exibida.
 */
export function describeFieldSource(
  source: Pick<FieldSource, "origem" | "disponibilizadaEm">,
  formatDay: (day: string) => string,
): string {
  if (source.origem === "NUMERO_CNJ") return "Pelo número do processo (CNJ)";
  return source.disponibilizadaEm
    ? `Monitoramento jurídico · comunicação de ${formatDay(source.disponibilizadaEm)}`
    : "Monitoramento jurídico";
}
