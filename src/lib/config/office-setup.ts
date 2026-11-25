/**
 * Primeira entrada do escritório, depois do checkout. O popup pergunta as
 * áreas e as formas de pagamento e grava só o que foi marcado.
 */

import { AREA_LABELS } from "@/lib/processos/labels";
import { PROCESS_AREAS } from "@/lib/processos/types";
import { DEFAULT_PAYMENT_METHODS } from "./payment-defaults";

export const OFFICE_SETUP_KEY = "office_setup_done";

export interface SetupChoice {
  value: string;
  label: string;
}

export const OFFICE_AREA_CHOICES: readonly SetupChoice[] = PROCESS_AREAS.map(
  (value) => ({ value, label: AREA_LABELS[value] ?? value }),
);

export const OFFICE_PAYMENT_CHOICES: readonly SetupChoice[] =
  DEFAULT_PAYMENT_METHODS.map((item) => ({
    value: item.value,
    label: item.label,
  }));

const AREA_VALUES = new Set<string>(PROCESS_AREAS);
const PAYMENT_VALUES = new Set(
  DEFAULT_PAYMENT_METHODS.map((item) => item.value),
);

/** Ainda não respondeu e ainda não tem área gravada. */
export function officeSetupPending(
  done: string | null,
  areaCount: number,
): boolean {
  if (done === "1") return false;
  return areaCount === 0;
}

export function parseOfficeSetupAnswers(input: {
  areas?: unknown;
  payments?: unknown;
}): { areas: string[]; payments: string[] } {
  const areas = uniqueKnown(input.areas, AREA_VALUES);
  const payments = uniqueKnown(input.payments, PAYMENT_VALUES);
  if (areas.length === 0) {
    throw new OfficeSetupError("Escolha ao menos uma área de atuação.");
  }
  if (payments.length === 0) {
    throw new OfficeSetupError("Escolha ao menos uma forma de pagamento.");
  }
  return { areas, payments };
}

export class OfficeSetupError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function uniqueKnown(value: unknown, allowed: Set<string>): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === "string" && allowed.has(item)) seen.add(item);
  }
  return [...seen];
}
