/**
 * Motor tributário v1 — puro, sem banco, em centavos.
 *
 * Simples Nacional Anexo IV: AE = (RBT12 × A − PD) ÷ RBT12, aplicada à
 * receita do mês. Só com RBT12 COMPLETO (escritório com 12 meses de
 * atividade antes do período); sem isso — ou acima do limite do Simples —
 * devolve `dados_insuficientes` e a tela pede o percentual do contador.
 * IBS/CBS por fora: só com alíquota informada pelo contador; a redução de
 * 30% do art. 127 LC 214 vale para IBS/CBS, nunca para o DAS.
 */
import { addMonthsToDateKey } from "@/lib/datas";

export interface TaxBracket {
  /** Limite superior da faixa (RBT12, reais), inclusive. */
  upTo: number;
  /** Alíquota nominal, %. */
  rate: number;
  /** Parcela a deduzir, reais. */
  deduction: number;
}

export interface TaxRuleLike {
  id?: number;
  code: string;
  version: number;
  status: string;
  validFrom: string;
  validTo: string | null;
  brackets: TaxBracket[];
}

export class TaxRuleError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Faixas ordenadas, limites crescentes, alíquota e dedução válidas. */
export function parseBrackets(raw: unknown): TaxBracket[] {
  if (!Array.isArray(raw) || raw.length === 0)
    throw new TaxRuleError("Regra sem faixas");
  const brackets = raw.map((b) => {
    const item = b as Partial<TaxBracket>;
    if (
      typeof item.upTo !== "number" ||
      typeof item.rate !== "number" ||
      typeof item.deduction !== "number" ||
      item.upTo <= 0 ||
      item.rate < 0 ||
      item.rate > 100 ||
      item.deduction < 0
    )
      throw new TaxRuleError("Faixa inválida na regra");
    return { upTo: item.upTo, rate: item.rate, deduction: item.deduction };
  });
  for (let i = 1; i < brackets.length; i++)
    if (brackets[i]!.upTo <= brackets[i - 1]!.upTo)
      throw new TaxRuleError("Faixas fora de ordem");
  return brackets;
}

/** Regra publicada vigente no mês ("AAAA-MM"); a de maior versão vence. */
export function ruleForPeriod<T extends TaxRuleLike>(
  rules: readonly T[],
  code: string,
  periodMonth: string,
): T | null {
  const day = `${periodMonth}-01`;
  return (
    rules
      .filter(
        (r) =>
          r.code === code &&
          r.status === "publicado" &&
          r.validFrom <= day &&
          (!r.validTo || r.validTo >= day),
      )
      .sort((a, b) => b.version - a.version)[0] ?? null
  );
}

/** Índice da faixa (0-based) para o RBT12 em centavos; -1 acima do limite. */
export function bracketIndex(
  brackets: readonly TaxBracket[],
  rbt12Cents: number,
): number {
  return brackets.findIndex((b) => rbt12Cents <= Math.round(b.upTo * 100));
}

/** Os 12 meses anteriores ao período ("AAAA-MM"), do mais antigo ao mais recente. */
export function rbt12Window(periodMonth: string): string[] {
  return Array.from({ length: 12 }, (_, i) =>
    addMonthsToDateKey(`${periodMonth}-01`, i - 12).slice(0, 7),
  );
}

export type SimplesEstimate =
  | {
      status: "ok";
      rbt12Cents: number;
      bracket: number;
      nominalRate: number;
      deductionCents: number;
      /** Fração (0,063 = 6,30%). */
      effectiveRate: number;
      revenueCents: number;
      estimatedCents: number;
    }
  | { status: "dados_insuficientes"; reason: string };

export function estimateSimplesAnexoIV(input: {
  rule: TaxRuleLike | null;
  periodMonth: string;
  /** Início das atividades ("AAAA-MM-DD"), se informado. */
  openedAt: string | null;
  /** Receita bruta por mês, em centavos (meses do RBT12). */
  monthlyRevenueCents: Readonly<Record<string, number>>;
  revenueCents: number;
}): SimplesEstimate {
  if (!input.rule)
    return {
      status: "dados_insuficientes",
      reason:
        "Sem tabela publicada para este período. Informe o percentual do contador.",
    };
  const window = rbt12Window(input.periodMonth);
  if (!input.openedAt || input.openedAt.slice(0, 7) > window[0]!)
    return {
      status: "dados_insuficientes",
      reason: input.openedAt
        ? "Escritório com menos de 12 meses de atividade: RBT12 incompleto. Informe o percentual do contador."
        : "Informe a data de início das atividades no perfil tributário.",
    };
  const rbt12Cents = window.reduce(
    (sum, m) => sum + (input.monthlyRevenueCents[m] ?? 0),
    0,
  );
  if (rbt12Cents <= 0)
    return {
      status: "dados_insuficientes",
      reason: "RBT12 zerado. Informe o percentual do contador.",
    };
  const brackets = parseBrackets(input.rule.brackets);
  const index = bracketIndex(brackets, rbt12Cents);
  if (index < 0)
    return {
      status: "dados_insuficientes",
      reason:
        "RBT12 acima do limite do Simples Nacional. Confirme o regime com o contador.",
    };
  const bracket = brackets[index]!;
  const deductionCents = Math.round(bracket.deduction * 100);
  const effectiveRate =
    (rbt12Cents * (bracket.rate / 100) - deductionCents) / rbt12Cents;
  return {
    status: "ok",
    rbt12Cents,
    bracket: index + 1,
    nominalRate: bracket.rate,
    deductionCents,
    effectiveRate,
    revenueCents: input.revenueCents,
    estimatedCents: Math.round(input.revenueCents * effectiveRate),
  };
}

export const ART127_REDUCTION = 0.3;

/** IBS+CBS fora do DAS: só com alíquota do contador; art. 127 reduz 30%
 * quando confirmado e vigente no período. */
export function estimateIbsCbs(input: {
  revenueCents: number;
  ratePercent: number | null;
  art127: {
    eligible: boolean;
    validFrom: string | null;
    validTo: string | null;
  };
  periodMonth: string;
}):
  | { status: "ok"; estimatedCents: number; reduced: boolean }
  | { status: "dados_insuficientes"; reason: string } {
  if (input.ratePercent == null)
    return {
      status: "dados_insuficientes",
      reason:
        "Alíquota de IBS/CBS ainda não definida. Informe a alíquota do contador.",
    };
  const day = `${input.periodMonth}-01`;
  const reduced =
    input.art127.eligible &&
    (!input.art127.validFrom || input.art127.validFrom <= day) &&
    (!input.art127.validTo || input.art127.validTo >= day);
  const rate = (input.ratePercent / 100) * (reduced ? 1 - ART127_REDUCTION : 1);
  return {
    status: "ok",
    estimatedCents: Math.round(input.revenueCents * rate),
    reduced,
  };
}

/** Reserva percentual sobre a base do mês. */
export function reserveEstimate(revenueCents: number, percent: number): number {
  return Math.max(0, Math.round((revenueCents * percent) / 100));
}

/** Valor exibido: pago › apurado › estimado — nunca a soma. */
export function displayedTax(input: {
  paidCents: number | null;
  assessedCents: number | null;
  estimatedCents: number | null;
}): {
  source: "pago" | "apurado" | "estimado" | "nenhum";
  cents: number | null;
} {
  if (input.paidCents != null && input.paidCents > 0)
    return { source: "pago", cents: input.paidCents };
  if (input.assessedCents != null)
    return { source: "apurado", cents: input.assessedCents };
  if (input.estimatedCents != null)
    return { source: "estimado", cents: input.estimatedCents };
  return { source: "nenhum", cents: null };
}
