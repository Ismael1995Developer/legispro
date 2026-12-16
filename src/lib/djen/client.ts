/**
 * Cliente da API Comunica/DJEN (CNJ) — publicações e intimações do Diário de
 * Justiça Eletrônico Nacional, consultadas pela OAB. Pública e gratuita.
 * Doc: https://comunicaapi.pje.jus.br
 */

import { getSettings } from "@/lib/integracoes/settings";
import { prisma } from "@/lib/prisma";
import { djenOabLimit } from "@/lib/modules/entitlements";
import { isRestrictedText } from "@/lib/publicacoes/text";

const BASE = "https://comunicaapi.pje.jus.br/api/v1/comunicacao";

/** Chaves da OAB configurável (Configurações → Integrações → DJEN). */
export const DJEN_KEYS = {
  numero: "djen_oab_numero",
  uf: "djen_oab_uf",
  /** Feature-042: lista JSON `[{ numero, uf }]`, na ordem de cadastro. */
  lista: "djen_oabs",
} as const;

export interface DjenOab {
  numero: string;
  uf: string;
}

const UF = /^[A-Z]{2}$/;

/** Normaliza uma OAB; inválida = `null`. Número só com dígitos (1–7). */
export function normalizeDjenOab(input: {
  numero?: unknown;
  uf?: unknown;
}): DjenOab | null {
  const numero = String(input.numero ?? "")
    .replace(/\D/g, "")
    .replace(/^0+/, "");
  const uf = String(input.uf ?? "")
    .trim()
    .toUpperCase();
  if (!numero || numero.length > 7 || !UF.test(uf)) return null;
  return { numero, uf };
}

/** Lê a lista gravada; JSON ruim ou item inválido é descartado. */
export function parseDjenOabList(raw: string | null | undefined): DjenOab[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: DjenOab[] = [];
    for (const item of parsed) {
      const oab =
        item && typeof item === "object"
          ? normalizeDjenOab(item as { numero?: unknown; uf?: unknown })
          : null;
      const key = oab ? `${oab.uf}:${oab.numero}` : "";
      if (oab && !seen.has(key)) {
        seen.add(key);
        out.push(oab);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export interface Publicacao {
  id: number;
  date: string; // ISO (YYYY-MM-DD)
  dateLabel: string; // DD/MM/AAAA
  tribunal: string;
  tipo: string;
  orgao: string;
  processo: string; // com máscara
  text: string; // texto limpo (sem HTML)
  link: string | null;
  processId: number | null;
  lookupSource: "OAB";
  originType: "TRIBUNAL" | "NAO_IDENTIFICADA";
  originLabel: string;
  contentKind: "PUBLICACAO" | "INTIMACAO" | "MOVIMENTACAO";
  /** Feature-074: comunicação sigilosa; `text` vem vazio. */
  restricted: boolean;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function contentKind(tipo: string): Publicacao["contentKind"] {
  const normalized = tipo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (normalized.includes("intim")) return "INTIMACAO";
  if (normalized.includes("moviment")) return "MOVIMENTACAO";
  return "PUBLICACAO";
}

interface RawItem {
  id: number;
  data_disponibilizacao?: string;
  datadisponibilizacao?: string;
  siglaTribunal?: string;
  tipoComunicacao?: string;
  nomeOrgao?: string;
  numeroprocessocommascara?: string;
  numero_processo?: string;
  texto?: string;
  link?: string | null;
}

export interface DjenOabsState {
  /** OABs cadastradas, na ordem (inclusive as acima do limite do plano). */
  oabs: DjenOab[];
  /** Quantas o plano permite consultar (Feature-042). */
  limit: number;
  /** "config" = OABs do escritório; "nenhuma" = nada cadastrado (MJ-004:
   * não há mais OAB padrão do ambiente). */
  fonte: "config" | "nenhuma";
}

/**
 * OABs do DJEN do escritório.
 *
 * Bloco A2: a fonte é a OAB unificada (`MonitoredOab` com `djenEnabled`), na
 * ordem de cadastro. Escritório ainda sem nenhuma linha (antes do backfill)
 * lê a configuração antiga (`djen_oabs` e, sem ela, `djen_oab_*`).
 * MJ-004: sem OAB do escritório, NENHUMA OAB é consultada (a OAB fixa do
 * ambiente, legado single-tenant, não vale mais).
 */
export async function getDjenOabs(tenantId: string): Promise<DjenOabsState> {
  const [rows, tenant] = await Promise.all([
    prisma.monitoredOab.findMany({
      where: { tenantId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { uf: true, number: true, djenEnabled: true },
    }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { entitlements: true },
    }),
  ]);
  const limit = djenOabLimit(tenant?.entitlements ?? null);
  if (rows.length > 0) {
    const oabs = rows
      .filter((row) => row.djenEnabled)
      .map((row) => ({ numero: row.number, uf: row.uf }));
    return { oabs, limit, fonte: oabs.length ? "config" : "nenhuma" };
  }
  const s = await getSettings(
    [DJEN_KEYS.lista, DJEN_KEYS.numero, DJEN_KEYS.uf],
    tenantId,
  );
  const lista = parseDjenOabList(s[DJEN_KEYS.lista]);
  if (lista.length > 0) return { oabs: lista, limit, fonte: "config" };
  const legado = normalizeDjenOab({
    numero: s[DJEN_KEYS.numero],
    uf: s[DJEN_KEYS.uf] || "RS",
  });
  if (legado) return { oabs: [legado], limit, fonte: "config" };
  return { oabs: [], limit, fonte: "nenhuma" };
}

/**
 * Feature-074.8: estado da consulta, para a tela não confundir falha com
 * "nenhuma publicação".
 * - `sem_configuracao`: o escritório não tem OAB para consultar;
 * - `sem_resultados`: consultou e não há comunicação (zero legítimo);
 * - `atualizado`: todas as OABs responderam e não restam páginas;
 * - `parcial`: alguma OAB falhou ou restam páginas além da primeira;
 * - `indisponivel`: nenhuma OAB respondeu;
 * - `limite`: o provedor pediu para esperar (HTTP 429) e nada respondeu.
 */
export type DjenQueryStatus =
  | "sem_configuracao"
  | "sem_resultados"
  | "atualizado"
  | "parcial"
  | "indisponivel"
  | "limite";

export type DjenOabOutcome =
  | { kind: "ok"; items: Publicacao[]; total: number | null; pageSize: number }
  | { kind: "limite"; retryAfterMs: number | null }
  | { kind: "erro" };

export interface DjenQueryState {
  status: DjenQueryStatus;
  fonte: "DJEN";
  /** A API devolve as mais recentes; não há recorte de datas confirmado. */
  periodo: string;
  consultadoEm: string;
  /** Última resposta válida usada (ISO); nula se nunca houve. */
  ultimaConsultaOk: string | null;
  /** Resultados antigos exibidos no lugar de uma OAB que falhou. */
  defasado: boolean;
}

/** Função pura: estado agregado das OABs consultadas. */
export function summarizeDjen(outcomes: DjenOabOutcome[]): DjenQueryStatus {
  if (outcomes.length === 0) return "sem_configuracao";
  const ok = outcomes.filter(
    (o): o is Extract<DjenOabOutcome, { kind: "ok" }> => o.kind === "ok",
  );
  if (ok.length === 0) {
    return outcomes.some((o) => o.kind === "limite")
      ? "limite"
      : "indisponivel";
  }
  if (ok.length < outcomes.length) return "parcial";
  const morePages = ok.some((o) =>
    o.total !== null ? o.total > o.items.length : o.items.length >= o.pageSize,
  );
  if (morePages) return "parcial";
  return ok.some((o) => o.items.length > 0) ? "atualizado" : "sem_resultados";
}

/** Uma página por OAB: nunca percorre o diário inteiro. */
export const DJEN_MAX_PAGE_SIZE = 50;
const DEFAULT_RETRY_MS = 60_000;
const MAX_RETRY_MS = 15 * 60_000;
const MAX_REMEMBERED = 500;

/** Última resposta válida e espera pedida pelo provedor, por escritório e
 * OAB (memória do processo; a chave sempre começa pelo escritório). */
const lastGood = new Map<string, { at: number; items: Publicacao[] }>();
const waitUntil = new Map<string, number>();

function remember(key: string, items: Publicacao[], at: number) {
  lastGood.delete(key);
  lastGood.set(key, { at, items });
  if (lastGood.size > MAX_REMEMBERED) {
    const oldest = lastGood.keys().next().value;
    if (oldest !== undefined) lastGood.delete(oldest);
  }
}

/** Só para testes: zera a memória entre casos. */
export function resetDjenMemoryForTests() {
  lastGood.clear();
  waitUntil.clear();
}

function retryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

export interface DjenResult {
  publicacoes: Publicacao[];
  estado: DjenQueryState;
}

/**
 * Busca as publicações/intimações mais recentes das OABs do escritório, até o
 * limite do plano (as primeiras da lista), sem repetir item, e diz o estado
 * da consulta. Não lança. Falha de uma OAB mantém o último resultado válido
 * dela (marcado como defasado).
 */
export async function fetchPublicacoesComEstado(
  tenantId: string,
  limit = 15,
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<DjenResult> {
  const pageSize = Math.min(DJEN_MAX_PAGE_SIZE, Math.max(1, limit));
  const { oabs, limit: maxOabs } = await getDjenOabs(tenantId);
  const ativas = oabs.slice(0, maxOabs);
  const startedAt = now();
  let oldestUsed: number | null = null;
  let defasado = false;
  const outcomes = await Promise.all(
    ativas.map(async (oab) => {
      const key = `${tenantId}|${oab.uf}|${oab.numero}`;
      const blocked = waitUntil.get(key);
      const outcome: DjenOabOutcome =
        blocked && blocked > startedAt
          ? { kind: "limite", retryAfterMs: blocked - startedAt }
          : await fetchPublicacoesDaOab(oab, pageSize, fetcher);
      if (outcome.kind === "ok") {
        remember(key, outcome.items, startedAt);
        oldestUsed = Math.min(oldestUsed ?? startedAt, startedAt);
        return { outcome, items: outcome.items };
      }
      if (outcome.kind === "limite" && !(blocked && blocked > startedAt)) {
        const wait = Math.min(
          MAX_RETRY_MS,
          outcome.retryAfterMs ?? DEFAULT_RETRY_MS,
        );
        if (waitUntil.size >= MAX_REMEMBERED) {
          for (const [k, until] of waitUntil) {
            if (until <= startedAt) waitUntil.delete(k);
          }
        }
        waitUntil.set(key, startedAt + wait);
      }
      const previous = lastGood.get(key);
      if (previous) {
        defasado = true;
        oldestUsed = Math.min(oldestUsed ?? previous.at, previous.at);
        return { outcome, items: previous.items };
      }
      return { outcome, items: [] as Publicacao[] };
    }),
  );
  const porId = new Map<number, Publicacao>();
  for (const item of outcomes.flatMap((o) => o.items)) {
    if (!porId.has(item.id)) porId.set(item.id, item);
  }
  const used = oldestUsed as number | null;
  return {
    publicacoes: [...porId.values()]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit),
    estado: {
      status: summarizeDjen(outcomes.map((o) => o.outcome)),
      fonte: "DJEN",
      periodo: `Comunicações mais recentes, até ${pageSize} por OAB`,
      consultadoEm: new Date(startedAt).toISOString(),
      ultimaConsultaOk: used !== null ? new Date(used).toISOString() : null,
      defasado,
    },
  };
}

/** Compatível com o uso antigo: só a lista. */
export async function fetchPublicacoes(
  tenantId: string,
  limit = 15,
): Promise<Publicacao[]> {
  return (await fetchPublicacoesComEstado(tenantId, limit)).publicacoes;
}

function toPublicacao(it: RawItem): Publicacao {
  const tribunal = it.siglaTribunal?.trim() ?? "";
  const tipo = it.tipoComunicacao?.trim() || "Comunicação";
  const text = it.texto ? stripHtml(it.texto) : "";
  // Feature-074: sigilo interrompe — nada do texto é exibido nem usado.
  const restricted = isRestrictedText(text);
  return {
    id: it.id,
    date: it.data_disponibilizacao ?? "",
    dateLabel: it.datadisponibilizacao ?? "",
    tribunal,
    tipo,
    orgao: it.nomeOrgao ?? "",
    processo: it.numeroprocessocommascara ?? it.numero_processo ?? "",
    text: restricted ? "" : text,
    restricted,
    link: it.link ?? null,
    processId: null,
    lookupSource: "OAB" as const,
    originType: tribunal
      ? ("TRIBUNAL" as const)
      : ("NAO_IDENTIFICADA" as const),
    originLabel: tribunal || "Origem não identificada",
    contentKind: contentKind(tipo),
  };
}

async function fetchPublicacoesDaOab(
  { numero, uf }: DjenOab,
  pageSize: number,
  fetcher: typeof fetch,
): Promise<DjenOabOutcome> {
  const url = `${BASE}?numeroOab=${numero}&ufOab=${uf}&itensPorPagina=${pageSize}&pagina=1`;
  try {
    const res = await fetcher(url, {
      headers: { Accept: "application/json" },
      // Feature-046.5: DJEN lento não prende a tela.
      signal: AbortSignal.timeout(15_000),
      // Cache de borda do Next por 10 min (evita martelar a API a cada load).
      next: { revalidate: 600 },
    } as RequestInit);
    if (res.status === 429) {
      return {
        kind: "limite",
        retryAfterMs: retryAfterMs(res.headers.get("retry-after")),
      };
    }
    if (!res.ok) return { kind: "erro" };
    const data = (await res.json()) as { items?: unknown; count?: unknown };
    if (!Array.isArray(data?.items)) return { kind: "erro" };
    const items = (data.items as RawItem[])
      .filter((it) => it && typeof it.id === "number")
      .map(toPublicacao);
    const total =
      typeof data.count === "number" && Number.isFinite(data.count)
        ? data.count
        : null;
    return { kind: "ok", items, total, pageSize };
  } catch {
    return { kind: "erro" };
  }
}
