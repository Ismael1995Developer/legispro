/** Helpers puros dos formulários de honorários (processo e cliente). */
import { formatBRL } from "@/lib/financeiro/labels";
import {
  FEE_KIND_LABELS,
  SUCCESS_BASE_LABELS,
  type FeeConfigurationDTO,
  type FeeKind,
  type SuccessBase,
} from "./fee-types";

export interface FeeExtraState {
  percentage: string;
  fixedAmount: number;
  hourlyRate: number;
  estimatedHours: string;
  stageLabel: string;
  successBase: SuccessBase | "";
  successBaseAmount: number;
  isContingent: boolean;
}

export const emptyFeeExtra = (): FeeExtraState => ({
  percentage: "30",
  fixedAmount: 0,
  hourlyRate: 0,
  estimatedHours: "",
  stageLabel: "",
  successBase: "",
  successBaseAmount: 0,
  isContingent: false,
});

export const EXTRA_FEE_KINDS = [
  "hora",
  "etapa",
  "exito",
  "mista",
] as const satisfies readonly FeeKind[];

export function isExtraKind(
  kind: FeeKind,
): kind is (typeof EXTRA_FEE_KINDS)[number] {
  return (EXTRA_FEE_KINDS as readonly string[]).includes(kind);
}

/** Campos do payload para as modalidades novas — só envia o que a
 * modalidade usa; vazio vira ausente (o servidor acusa o que falta). */
export function extraFeePayload(
  kind: FeeKind,
  s: FeeExtraState,
): Record<string, unknown> {
  const out: Record<string, unknown> = { isContingent: s.isContingent };
  const money = (v: number) => (v > 0 ? v : undefined);
  const text = (v: string) => (v.trim() ? v.trim() : undefined);
  if (kind === "hora") {
    out.hourlyRate = money(s.hourlyRate);
    out.estimatedHours = text(s.estimatedHours);
  }
  if (kind === "etapa") {
    out.fixedAmount = money(s.fixedAmount);
    out.stageLabel = text(s.stageLabel);
  }
  if (kind === "exito") {
    out.percentage = text(s.percentage);
    out.successBase = s.successBase || undefined;
    if (s.successBase && s.successBase !== "causa")
      out.successBaseAmount = money(s.successBaseAmount);
  }
  if (kind === "mista") {
    out.fixedAmount = money(s.fixedAmount);
    out.percentage = text(s.percentage);
  }
  return out;
}

const FREQUENCY_LABELS: Record<string, string> = {
  semanal: "Semanal",
  quinzenal: "Quinzenal",
  mensal: "Mensal",
  bimestral: "Bimestral",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
  personalizada: "Personalizada",
};

export function feeKindLabel(kind: FeeKind): string {
  return FEE_KIND_LABELS[kind] ?? kind;
}

export function feeSummary(fee: FeeConfigurationDTO): string {
  const estimate =
    fee.estimatedAmount != null
      ? ` — estimativa ${formatBRL(fee.estimatedAmount)}`
      : "";
  const contingent = fee.isContingent ? " (condicionado ao resultado)" : "";
  switch (fee.kind) {
    case "percentual":
      return `${fee.percentage}% do valor da causa${fee.percentagePreview != null ? ` — prévia ${formatBRL(fee.percentagePreview)}` : ""}${contingent}`;
    case "fixo":
      return `${formatBRL(fee.fixedAmount ?? 0)}${fee.fixedPaymentPlan ? ` — ${fee.fixedPaymentPlan}` : ""}${contingent}`;
    case "recorrente":
      return `${formatBRL(fee.recurringAmount ?? 0)} / ${FREQUENCY_LABELS[fee.recurringFrequency ?? ""] ?? fee.recurringFrequency}`;
    case "hora":
      return `${formatBRL(fee.hourlyRate ?? 0)}/hora${fee.estimatedHours ? ` × ${fee.estimatedHours} h` : ""}${estimate}${contingent}`;
    case "etapa":
      return `${fee.stageLabel ?? "Etapa"}: ${formatBRL(fee.fixedAmount ?? 0)}${contingent}`;
    case "exito": {
      const base = fee.successBase
        ? SUCCESS_BASE_LABELS[fee.successBase]
        : "base não definida";
      return `${fee.percentage ?? 0}% sobre ${base.toLowerCase()}${estimate}${contingent}`;
    }
    case "mista":
      return `${formatBRL(fee.fixedAmount ?? 0)} + ${fee.percentage ?? 0}%${estimate}${contingent}`;
    default:
      return "";
  }
}
