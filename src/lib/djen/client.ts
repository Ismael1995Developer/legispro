/**
 * Cliente da API Comunica/DJEN (CNJ) — publicações e intimações do Diário de
 * Justiça Eletrônico Nacional, consultadas pela OAB. Pública e gratuita.
 * Doc: https://comunicaapi.pje.jus.br
 */

import { getSettings } from "@/lib/integracoes/settings";
import { prisma } from "@/lib/prisma";
import { djenOabLimit } from "@/lib/modules/entitlements";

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
 * Busca as publicações/intimações mais recentes das OABs do escritório, até o
 * limite do plano (as primeiras da lista), sem repetir item. Não lança —
 * retorna lista vazia em caso de falha.
 */
export async function fetchPublicacoes(
  tenantId: string,
  limit = 15,
): Promise<Publicacao[]> {
  const { oabs, limit: maxOabs } = await getDjenOabs(tenantId);
  const ativas = oabs.slice(0, maxOabs);
  const listas = await Promise.all(
    ativas.map((oab) => fetchPublicacoesDaOab(oab, limit)),
  );
  const porId = new Map<number, Publicacao>();
  for (const item of listas.flat()) {
    if (!porId.has(item.id)) porId.set(item.id, item);
  }
  return [...porId.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

async function fetchPublicacoesDaOab(
  { numero, uf }: DjenOab,
  limit: number,
): Promise<Publicacao[]> {
  const url = `${BASE}?numeroOab=${numero}&ufOab=${uf}&itensPorPagina=${limit}&pagina=1`;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      // Feature-046.5: DJEN lento não prende a tela (leitura; erro vira lista vazia).
      signal: AbortSignal.timeout(15_000),
      // Cache de borda do Next por 10 min (evita martelar a API a cada load).
      next: { revalidate: 600 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: RawItem[] };
    return (data.items ?? []).map((it) => {
      const tribunal = it.siglaTribunal?.trim() ?? "";
      const tipo = it.tipoComunicacao?.trim() || "Comunicação";
      return {
        id: it.id,
        date: it.data_disponibilizacao ?? "",
        dateLabel: it.datadisponibilizacao ?? "",
        tribunal,
        tipo,
        orgao: it.nomeOrgao ?? "",
        processo: it.numeroprocessocommascara ?? it.numero_processo ?? "",
        text: it.texto ? stripHtml(it.texto) : "",
        link: it.link ?? null,
        processId: null,
        lookupSource: "OAB" as const,
        originType: tribunal
          ? ("TRIBUNAL" as const)
          : ("NAO_IDENTIFICADA" as const),
        originLabel: tribunal || "Origem não identificada",
        contentKind: contentKind(tipo),
      };
    });
  } catch {
    return [];
  }
}
