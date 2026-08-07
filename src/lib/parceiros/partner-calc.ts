/**
 * Cálculo puro da participação de advogados parceiros — sem banco, testável
 * isoladamente. `contractualBase`/`succumbencyBase` são estimativas (ver
 * `computeGrossFees` em fee-repository.ts) e nunca valores efetivamente
 * faturados/recebidos.
 */

export interface PartnerShareInput {
  participationType:
    | "percentual_contratual"
    | "percentual_sucumbencia"
    | "percentual_ambos"
    | "fixo";
  percentage: number | null;
  fixedAmount: number | null;
}

export function computePartnerShare(
  partner: PartnerShareInput,
  contractualBase: number,
  succumbencyBase: number,
): number {
  if (partner.participationType === "fixo") return partner.fixedAmount ?? 0;
  const pct = (partner.percentage ?? 0) / 100;
  if (partner.participationType === "percentual_contratual")
    return contractualBase * pct;
  if (partner.participationType === "percentual_sucumbencia")
    return succumbencyBase * pct;
  return (contractualBase + succumbencyBase) * pct;
}

/**
 * A soma dos percentuais não pode ultrapassar 100% DENTRO DA MESMA BASE.
 * `percentual_ambos` conta para as duas somas simultaneamente. Ignora
 * participações do tipo `fixo` (não competem por percentual).
 */
export function validatePartnerPercentages(
  partners: {
    id?: number;
    participationType: string;
    percentage: number | null;
  }[],
): string | null {
  let contractualSum = 0;
  let succumbencySum = 0;
  for (const p of partners) {
    const pct = p.percentage ?? 0;
    if (
      p.participationType === "percentual_contratual" ||
      p.participationType === "percentual_ambos"
    )
      contractualSum += pct;
    if (
      p.participationType === "percentual_sucumbencia" ||
      p.participationType === "percentual_ambos"
    )
      succumbencySum += pct;
  }
  if (contractualSum > 100)
    return "A soma dos percentuais sobre honorários contratuais ultrapassa 100%";
  if (succumbencySum > 100)
    return "A soma dos percentuais sobre a sucumbência ultrapassa 100%";
  return null;
}
