/**
 * Cliente da API Comunica/DJEN (CNJ) — publicações e intimações do Diário de
 * Justiça Eletrônico Nacional, consultadas pela OAB. Pública e gratuita.
 * Doc: https://comunicaapi.pje.jus.br
 */

import { OFFICE } from "@/lib/documentos/office";

const BASE = "https://comunicaapi.pje.jus.br/api/v1/comunicacao";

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
}

/** Extrai número e UF da OAB do escritório (ex.: "OAB/RS 137.760"). */
export function parseOab(oab = OFFICE.oab): { numero: string; uf: string } {
  const uf = oab.match(/\/([A-Z]{2})/)?.[1] ?? "RS";
  const numero = oab.replace(/\D/g, "");
  return { numero, uf };
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

/**
 * Busca as publicações/intimações mais recentes da OAB. Não lança — retorna
 * lista vazia em caso de falha.
 */
export async function fetchPublicacoes(limit = 15): Promise<Publicacao[]> {
  const { numero, uf } = parseOab();
  if (!numero) return [];
  const url = `${BASE}?numeroOab=${numero}&ufOab=${uf}&itensPorPagina=${limit}&pagina=1`;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      // Cache de borda do Next por 10 min (evita martelar a API a cada load).
      next: { revalidate: 600 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: RawItem[] };
    return (data.items ?? []).map((it) => ({
      id: it.id,
      date: it.data_disponibilizacao ?? "",
      dateLabel: it.datadisponibilizacao ?? "",
      tribunal: it.siglaTribunal ?? "",
      tipo: it.tipoComunicacao ?? "Comunicação",
      orgao: it.nomeOrgao ?? "",
      processo: it.numeroprocessocommascara ?? it.numero_processo ?? "",
      text: it.texto ? stripHtml(it.texto) : "",
      link: it.link ?? null,
    }));
  } catch {
    return [];
  }
}
