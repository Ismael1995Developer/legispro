/**
 * Feature-074.8: texto do estado da consulta ao DJEN — função pura, usada
 * pela tela. Falha nunca vira "nenhuma publicação".
 */
import { formatDateTimeBR } from "@/lib/datas";
import type { DjenQueryState } from "./client";

export interface DjenStatusText {
  tone: "info" | "warning";
  message: string;
  /** "Última consulta bem-sucedida: …" (ou que nunca houve). */
  lastSuccess: string;
}

const MESSAGES: Record<DjenQueryState["status"], string> = {
  sem_configuracao:
    "Nenhuma OAB do escritório está configurada para esta consulta.",
  sem_resultados:
    "Consulta concluída: não há comunicação para as OABs do escritório.",
  atualizado: "Consulta atualizada.",
  parcial:
    "Cobertura parcial: há mais comunicações do que as exibidas ou alguma OAB não respondeu.",
  indisponivel: "O Diário não respondeu agora. Tente de novo mais tarde.",
  limite:
    "O Diário pediu um intervalo entre consultas. Tente de novo mais tarde.",
};

export function djenStatusText(estado: DjenQueryState): DjenStatusText {
  const stale = estado.defasado && estado.ultimaConsultaOk;
  const message = stale
    ? `${MESSAGES[estado.status]} Exibindo o último resultado válido, de ${formatDateTimeBR(estado.ultimaConsultaOk)}.`
    : MESSAGES[estado.status];
  return {
    tone:
      estado.status === "atualizado" ||
      estado.status === "sem_resultados" ||
      estado.status === "sem_configuracao"
        ? "info"
        : "warning",
    message,
    lastSuccess: estado.ultimaConsultaOk
      ? `Última consulta bem-sucedida: ${formatDateTimeBR(estado.ultimaConsultaOk)}`
      : "Ainda não houve consulta bem-sucedida.",
  };
}
