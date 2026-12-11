/**
 * Direção do acordo — de que lado o dinheiro vai. Pura, segura no navegador.
 *
 * - `receber` (padrão, todo acordo antigo): parcelas são receitas; a parte do
 *   cliente (valor − honorário contratual) vira repasse ao cliente.
 * - `pagar`: o escritório paga a outra parte; parcelas são despesas, sem
 *   honorário, sem repasse ao cliente e sem parceiro.
 * - `sem_impacto`: reservado (o banco aceita); ainda não criado pela tela.
 */
import type { EntryNature } from "@/lib/financeiro/nature";

export const AGREEMENT_DIRECTIONS = [
  "receber",
  "pagar",
  "sem_impacto",
] as const;
export type AgreementDirection = (typeof AGREEMENT_DIRECTIONS)[number];

/** Direções que a criação aceita hoje. */
export const CREATABLE_DIRECTIONS = ["receber", "pagar"] as const;

export const AGREEMENT_DIRECTION_LABELS: Record<AgreementDirection, string> = {
  receber: "A receber",
  pagar: "A pagar",
  sem_impacto: "Sem impacto financeiro",
};

export function asAgreementDirection(value: unknown): AgreementDirection {
  return (AGREEMENT_DIRECTIONS as readonly unknown[]).includes(value)
    ? (value as AgreementDirection)
    : "receber";
}

/** Parte da parcela destinada ao cliente. Sucumbência não entra (é paga por
 * fora do valor acordado); fora de `receber` não há repasse. */
export function agreementClientAmount(
  direction: unknown,
  amount: number,
  feeAmount: number,
): number {
  if (asAgreementDirection(direction) !== "receber") return 0;
  return Math.max(0, amount - feeAmount);
}

/** Forma do lançamento gerado por parcela. */
export function installmentEntryShape(
  direction: AgreementDirection,
  fees: { feeAmount: number; succumbencyFeeAmount: number },
): { type: "receita" | "despesa"; nature: EntryNature; category: string } {
  if (direction === "pagar")
    return {
      type: "despesa",
      nature: "despesa_operacional",
      category: "outros",
    };
  return {
    type: "receita",
    nature: "receita_honorario",
    category:
      fees.succumbencyFeeAmount > 0 && fees.feeAmount === 0
        ? "honorarios_sucumbenciais"
        : "honorarios_contratuais",
  };
}
