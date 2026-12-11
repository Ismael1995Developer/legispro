/**
 * Estimativa de honorários por modalidade — pura, segura no navegador.
 * Estimativa NUNCA é lançamento: o valor cobrado nasce de acordo/lançamento.
 *
 * - percentual: % × valor da causa;
 * - fixo / etapa: valor fixo;
 * - recorrente: valor × quantidade (sem quantidade: 1 período);
 * - hora: valor da hora × horas estimadas (sem horas: sem estimativa);
 * - êxito: % × base escolhida; "causa" usa o valor da causa, as demais
 *   exigem o valor informado — nunca assumido;
 * - mista: fixo + % × valor da causa.
 * Condicionado (`isContingent`) fica fora da receita prevista.
 */
import type { FeeKind, SuccessBase } from "./fee-types";

export interface FeeEstimateInput {
  kind: FeeKind | string;
  percentage: number | null;
  fixedAmount: number | null;
  recurringAmount: number | null;
  recurringOccurrences: number | null;
  hourlyRate: number | null;
  estimatedHours: number | null;
  successBase: SuccessBase | string | null;
  successBaseAmount: number | null;
  isContingent: boolean;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export function estimateFee(
  fee: FeeEstimateInput,
  claimValue: number | null,
): number | null {
  const pct = (fee.percentage ?? 0) / 100;
  switch (fee.kind) {
    case "percentual":
      return claimValue == null || fee.percentage == null
        ? null
        : round2(claimValue * pct);
    case "fixo":
    case "etapa":
      return fee.fixedAmount;
    case "recorrente":
      return fee.recurringAmount == null
        ? null
        : round2(fee.recurringAmount * (fee.recurringOccurrences ?? 1));
    case "hora":
      return fee.hourlyRate == null || fee.estimatedHours == null
        ? null
        : round2(fee.hourlyRate * fee.estimatedHours);
    case "exito": {
      if (fee.percentage == null || !fee.successBase) return null;
      const base =
        fee.successBase === "causa" ? claimValue : fee.successBaseAmount;
      return base == null ? null : round2(base * pct);
    }
    case "mista": {
      if (fee.fixedAmount == null && fee.percentage == null) return null;
      const variable =
        fee.percentage != null && claimValue != null ? claimValue * pct : 0;
      return round2((fee.fixedAmount ?? 0) + variable);
    }
    default:
      return null;
  }
}

/** Entra na receita prevista? Condicionado só depois de reconhecido. */
export function countsAsExpectedRevenue(
  fee: Pick<FeeEstimateInput, "isContingent">,
): boolean {
  return !fee.isContingent;
}
