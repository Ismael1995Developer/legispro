/**
 * Plano de parcelas do acordo — função pura, segura no navegador.
 *
 * Dois modos:
 * - `por_parcela`: N parcelas de `amount` cada (o total é consequência);
 * - `por_total`: `total` dividido em N parcelas em centavos, sobra dos
 *   centavos na ÚLTIMA (mesma regra de financeiro/installments.ts).
 * Entrada opcional: primeira linha com data e valor próprios; no modo
 * `por_total` ela sai do total antes da divisão.
 */
import {
  buildUniformInstallments,
  type AgreementFrequency,
  type UniformInstallmentDraft,
} from "./status";

export interface InstallmentPlanDraft extends UniformInstallmentDraft {
  isDownPayment: boolean;
}

export type AgreementPlanInput = {
  count: number;
  firstDueDate: string;
  frequency: AgreementFrequency;
  downPayment?: { amount: number; dueDate: string } | null;
} & (
  { mode: "por_parcela"; amount: number } | { mode: "por_total"; total: number }
);

export class AgreementPlanError extends Error {}

const toCents = (value: number) => Math.round(value * 100);

export function planAgreementInstallments(
  input: AgreementPlanInput,
): InstallmentPlanDraft[] {
  const count = Math.floor(input.count);
  if (!Number.isFinite(count) || count < 1)
    throw new AgreementPlanError("Informe ao menos uma parcela.");
  if (!input.firstDueDate)
    throw new AgreementPlanError("Informe o vencimento da primeira parcela.");

  const down = input.downPayment ?? null;
  const downCents = down ? toCents(down.amount) : 0;
  if (down && (downCents <= 0 || !down.dueDate))
    throw new AgreementPlanError(
      "Entrada precisa de valor maior que zero e data.",
    );

  let amounts: number[];
  if (input.mode === "por_parcela") {
    const cents = toCents(input.amount);
    if (cents <= 0) throw new AgreementPlanError("Informe o valor da parcela.");
    amounts = Array.from({ length: count }, () => cents);
  } else {
    const rest = toCents(input.total) - downCents;
    if (rest < count)
      throw new AgreementPlanError(
        down
          ? "A entrada deixa menos que R$ 0,01 por parcela: revise o total, a entrada ou a quantidade."
          : "O total precisa ser de ao menos R$ 0,01 por parcela.",
      );
    const base = Math.floor(rest / count);
    amounts = Array.from({ length: count }, (_, i) =>
      i === count - 1 ? base + (rest - base * count) : base,
    );
  }

  const regular = buildUniformInstallments(
    count,
    0,
    input.firstDueDate,
    input.frequency,
  ).map((draft, i) => ({
    ...draft,
    baseAmount: amounts[i]! / 100,
    isDownPayment: false,
  }));

  return down
    ? [
        {
          dueDate: down.dueDate,
          baseAmount: downCents / 100,
          adjustmentAmount: 0,
          discountAmount: 0,
          isDownPayment: true,
        },
        ...regular,
      ]
    : regular;
}

/** Soma em centavos (evita 0,1 + 0,2). */
export function planTotal(
  rows: readonly {
    baseAmount: number;
    adjustmentAmount: number;
    discountAmount: number;
  }[],
): number {
  return (
    rows.reduce(
      (sum, r) =>
        sum +
        toCents(r.baseAmount) +
        toCents(r.adjustmentAmount) -
        toCents(r.discountAmount),
      0,
    ) / 100
  );
}
