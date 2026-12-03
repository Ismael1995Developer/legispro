/**
 * Link "Conferir e registrar" de uma audiência indicada numa comunicação —
 * função pura, usada pela caixa, pelo Dashboard e pela Agenda. Abre o
 * formulário de audiência do processo já preenchido; quem grava é a pessoa.
 */

export interface HearingPrefillParams {
  processId: number;
  publicationId: number;
  date: string | null; // YYYY-MM-DD
  time: string | null; // HH:mm
  type: string | null;
}

export function hearingPrefillHref(params: HearingPrefillParams): string {
  const query = new URLSearchParams({ novaAudiencia: params.date ?? "" });
  if (params.time) query.set("hora", params.time);
  if (params.type) query.set("tipo", params.type);
  query.set("publicacao", String(params.publicationId));
  return `/painel/processos/${params.processId}?${query.toString()}`;
}

/** Lê os parâmetros do link (formato conferido; o resto é ignorado). */
export function readHearingPrefill(search: string): {
  date: string;
  time: string;
  type: string;
  publicationId: number | null;
} | null {
  const params = new URLSearchParams(search);
  if (!params.has("novaAudiencia")) return null;
  const date = params.get("novaAudiencia") ?? "";
  const time = params.get("hora") ?? "";
  const publication = Number(params.get("publicacao"));
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
    time: /^\d{2}:\d{2}$/.test(time) ? time : "",
    type: params.get("tipo") ?? "",
    publicationId:
      Number.isInteger(publication) && publication > 0 ? publication : null,
  };
}
