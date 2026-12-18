import {
  addDaysToDateKey,
  dateOnlyKey,
  isValidDateKey,
  saoPauloDateKey,
} from "@/lib/datas";

/**
 * Atalhos de prorrogação do prazo no card. Poucos de propósito (lei de
 * Hick): o resto vai em "Outra data". São dias CORRIDOS: o LegisPro não tem
 * calendário de feriados nem de suspensão de expediente, então nada aqui
 * conta prazo processual. Cada atalho mostra a data resultante e avisa
 * quando ela cai em fim de semana; quem decide é a pessoa.
 */
export const POSTPONE_DAYS = [1, 3, 7] as const;

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;

function weekdayIndex(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** "sex" para 2026-12-18. */
export function weekdayShortBR(dateKey: string): string {
  return WEEKDAYS[weekdayIndex(dateKey)];
}

export function isWeekendKey(dateKey: string): boolean {
  const index = weekdayIndex(dateKey);
  return index === 0 || index === 6;
}

/** "sex, 18/12" — curto o bastante para caber no atalho. */
export function shortDateBR(dateKey: string): string {
  const [, month, day] = dateKey.split("-");
  return `${weekdayShortBR(dateKey)}, ${day}/${month}`;
}

export interface PostponeOption {
  days: number;
  dateKey: string;
  weekend: boolean;
}

/**
 * Prorrogar parte do prazo atual; prazo já vencido (ou ausente) parte de
 * hoje, senão "+1 dia" de um prazo vencido continuaria vencido.
 */
export function postponeOptions(
  dueDate: string | null,
  today: string = saoPauloDateKey(),
): PostponeOption[] {
  const current = dateOnlyKey(dueDate);
  const base = current && current > today ? current : today;
  return POSTPONE_DAYS.map((days) => {
    const dateKey = addDaysToDateKey(base, days);
    return { days, dateKey, weekend: isWeekendKey(dateKey) };
  });
}

/** Data digitada no campo "Outra data" (AAAA-MM-DD) ou `null` se inválida. */
export function parseDueInput(value: string): string | null {
  const key = value.trim();
  return isValidDateKey(key) ? key : null;
}
