/**
 * Liquidações (N por título) — regras PURAS, sem banco, seguras no navegador
 * (o modal usa as mesmas). O serviço com transação fica em settlement.ts.
 *
 * Cache no título (o que os relatórios já leem):
 *   paidAmount = soma das liquidações `pagamento` não estornadas;
 *   paidAt     = data da última delas (null se não houver).
 * Diferenças nunca viram honorário por engano:
 *   - desconto, perda, ajuste_autorizado reduzem o VALOR do título (o
 *     original fica em `originalAmount`); parcela de acordo não aceita —
 *     ela muda pela edição da parcela, que mantém honorário e cliente;
 *   - juros, multa, correção, adiantamento e outro ajuste geram um
 *     lançamento acompanhante com natureza própria (receita financeira,
 *     honorário antecipado, etc.), já liquidado na mesma data.
 */
import { z } from "zod";
import { dateOnlyKey } from "@/lib/datas";
import { requestKeyField } from "@/lib/request-key";
import type { EntryNature } from "./nature";
import { PAYMENT_METHODS } from "./types";
import { futurePaymentError } from "./date-guards";

export const SETTLEMENT_KINDS = [
  "pagamento",
  "desconto",
  "perda",
  "ajuste_autorizado",
  "juros",
  "multa",
  "correcao",
  "adiantamento",
  "outro_ajuste",
] as const;
export type SettlementKind = (typeof SETTLEMENT_KINDS)[number];

export const SETTLEMENT_KIND_LABELS: Record<SettlementKind, string> = {
  pagamento: "Pagamento",
  desconto: "Desconto concedido",
  perda: "Perda (não será recebido)",
  ajuste_autorizado: "Ajuste autorizado",
  juros: "Juros",
  multa: "Multa",
  correcao: "Correção monetária",
  adiantamento: "Adiantamento",
  outro_ajuste: "Outro acréscimo",
};

export const REDUCING_KINDS: readonly SettlementKind[] = [
  "desconto",
  "perda",
  "ajuste_autorizado",
];
export const COMPANION_KINDS: readonly SettlementKind[] = [
  "juros",
  "multa",
  "correcao",
  "adiantamento",
  "outro_ajuste",
];

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;
const optText = (max: number) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

export const createSettlementSchema = z
  .object({
    kind: z.enum(SETTLEMENT_KINDS),
    amount: z.preprocess(
      (v) => (typeof v === "string" ? Number(v.replace(",", ".")) : v),
      z.number().positive("Informe um valor maior que zero").max(1e11),
    ),
    settledAt: z
      .string()
      .refine((v) => dateOnlyKey(v) !== null, "Data inválida"),
    paymentMethod: z.preprocess(
      emptyToUndef,
      z.enum(PAYMENT_METHODS).optional(),
    ),
    accountId: z.preprocess(
      (v) => (v === "" || v == null ? undefined : Number(v)),
      z.number().int().positive().optional(),
    ),
    receiptReference: optText(200),
    notes: optText(1000),
    /** Obrigatória: duplo clique e reenvio devolvem a MESMA liquidação. */
    requestKey: requestKeyField,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.requestKey)
      ctx.addIssue({
        code: "custom",
        path: ["requestKey"],
        message: "Chave da requisição ausente",
      });
    const error = futurePaymentError(value.settledAt);
    if (error)
      ctx.addIssue({ code: "custom", path: ["settledAt"], message: error });
  });
export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;

export const reverseSettlementSchema = z
  .object({
    reason: z.string().trim().min(3, "Informe o motivo do estorno").max(500),
  })
  .strict();

type Cents = number;

export interface SettlementEntryState {
  type: "receita" | "despesa";
  amountCents: Cents;
  originalAmountCents: Cents | null;
  canceled: boolean;
  isAgreementInstallment: boolean;
}

export interface ActiveSettlement {
  kind: SettlementKind;
  amountCents: Cents;
  /** "AAAA-MM-DD". */
  settledAt: string;
}

export interface SettlementPlan {
  amountCents: Cents;
  originalAmountCents: Cents | null;
  companion: { type: "receita" | "despesa"; nature: EntryNature } | null;
}

export class SettlementRuleError extends Error {}

export function paidCentsOf(active: readonly ActiveSettlement[]): Cents {
  return active
    .filter((s) => s.kind === "pagamento")
    .reduce((sum, s) => sum + s.amountCents, 0);
}

/** Cache do título a partir das liquidações ativas. */
export function settlementCache(active: readonly ActiveSettlement[]): {
  paidCents: Cents | null;
  paidAt: string | null;
} {
  const payments = active.filter((s) => s.kind === "pagamento");
  if (!payments.length) return { paidCents: null, paidAt: null };
  return {
    paidCents: paidCentsOf(payments),
    paidAt: payments
      .map((s) => s.settledAt)
      .sort()
      .at(-1)!,
  };
}

function companionNature(
  type: "receita" | "despesa",
  kind: SettlementKind,
): EntryNature {
  if (type === "despesa") return "despesa_operacional";
  if (kind === "adiantamento") return "receita_honorario";
  if (kind === "outro_ajuste") return "receita_outros";
  return "receita_financeira";
}

/** Valida e calcula o efeito de uma nova liquidação. */
export function planSettlement(
  entry: SettlementEntryState,
  active: readonly ActiveSettlement[],
  input: { kind: SettlementKind; amountCents: Cents },
): SettlementPlan {
  if (entry.canceled)
    throw new SettlementRuleError(
      "Lançamento cancelado não pode ser liquidado.",
    );
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0)
    throw new SettlementRuleError("Informe um valor maior que zero.");
  const remaining = entry.amountCents - paidCentsOf(active);
  const same = {
    amountCents: entry.amountCents,
    originalAmountCents: entry.originalAmountCents,
    companion: null,
  };

  if (input.kind === "pagamento") {
    if (remaining <= 0)
      throw new SettlementRuleError("Este lançamento já está quitado.");
    if (input.amountCents > remaining)
      throw new SettlementRuleError(
        "Valor maior que o saldo. A diferença a maior deve ser registrada como juros, multa, correção ou adiantamento.",
      );
    return same;
  }

  if (REDUCING_KINDS.includes(input.kind)) {
    if (entry.isAgreementInstallment)
      throw new SettlementRuleError(
        "Parcela de acordo: ajuste o valor pela edição da parcela, que mantém honorário e parte do cliente corretos.",
      );
    if (input.amountCents > remaining)
      throw new SettlementRuleError(
        "O abatimento não pode passar do saldo em aberto.",
      );
    return {
      amountCents: entry.amountCents - input.amountCents,
      originalAmountCents: entry.originalAmountCents ?? entry.amountCents,
      companion: null,
    };
  }

  return {
    ...same,
    companion: {
      type: entry.type,
      nature: companionNature(entry.type, input.kind),
    },
  };
}

/** Efeito do estorno de uma liquidação ativa. */
export function planReversal(
  entry: Pick<SettlementEntryState, "amountCents" | "originalAmountCents">,
  settlement: { kind: SettlementKind; amountCents: Cents },
): {
  amountCents: Cents;
  originalAmountCents: Cents | null;
  cancelCompanion: boolean;
} {
  if (REDUCING_KINDS.includes(settlement.kind)) {
    const restored = entry.amountCents + settlement.amountCents;
    return {
      amountCents: restored,
      originalAmountCents:
        entry.originalAmountCents === restored
          ? null
          : entry.originalAmountCents,
      cancelCompanion: false,
    };
  }
  return {
    amountCents: entry.amountCents,
    originalAmountCents: entry.originalAmountCents,
    cancelCompanion: COMPANION_KINDS.includes(settlement.kind),
  };
}
