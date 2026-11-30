/**
 * Data e horário de um aviso de manutenção (Feature-064), sempre no horário de
 * Brasília (`America/Sao_Paulo`), qualquer que seja o fuso do navegador.
 * Isomórfico: usado pelo pop-up e pelo histórico.
 */

import {
  formatDateTimeBR,
  formatLongDateBR,
  formatTimeBR,
  saoPauloDateKey,
} from "@/lib/datas";

const SUFFIX = " (horário de Brasília)";

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * - mesmo dia: "Terça-feira, 1 de dezembro de 2026, das 22:00 às 23:30 (horário de Brasília)"
 * - dias diferentes: "De 01/12/2026 22:00 até 02/12/2026 02:00 (horário de Brasília)"
 * - sem previsão: "Terça-feira, 1 de dezembro de 2026, a partir das 22:00 (horário de Brasília)"
 *
 * Data inválida devolve "" (a tela omite a linha em vez de mostrar lixo).
 */
export function maintenanceWindowText(
  startsAt: string,
  endsAt: string | null,
): string {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return "";
  const day = capitalize(formatLongDateBR(saoPauloDateKey(start)));
  const end = endsAt ? new Date(endsAt) : null;
  if (!end || Number.isNaN(end.getTime()) || end <= start) {
    return `${day}, a partir das ${formatTimeBR(start)}${SUFFIX}`;
  }
  if (saoPauloDateKey(start) === saoPauloDateKey(end)) {
    return `${day}, das ${formatTimeBR(start)} às ${formatTimeBR(end)}${SUFFIX}`;
  }
  return `De ${formatDateTimeBR(start)} até ${formatDateTimeBR(end)}${SUFFIX}`;
}
