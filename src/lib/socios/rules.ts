/**
 * Regras puras de sócios, pró-labore e distribuição (Fase 6). Tudo em
 * centavos; seguro no navegador.
 *
 * Pró-labore: custo do escritório = bruto + patronal. INSS e IRRF retidos
 * saem do bruto (não são custo extra). IRRF é INFORMADO — a tabela vigente
 * não é fixada aqui; o teto do INSS também vem da configuração.
 *
 * Distribuição (Lei 15.270/2025): acima de R$ 50 mil no mês, do mesmo
 * escritório ao mesmo sócio, há retenção de 10% sobre o TOTAL do mês.
 * Alerta anual em R$ 600 mil — sem afirmar o imposto pessoal do sócio.
 */

export const DISTRIBUTION_MONTHLY_LIMIT_CENTS = 50_000_00;
export const DISTRIBUTION_RETENTION_RATE = 0.1;
export const DISTRIBUTION_ANNUAL_ALERT_CENTS = 600_000_00;

export class PartnerRuleError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export const toCents = (value: number) => Math.round(value * 100);
export const fromCents = (cents: number) => cents / 100;

export interface ProLaboreInput {
  grossCents: number;
  /** % (ex.: 11). */
  inssRate: number;
  /** % (ex.: 20). */
  employerRate: number;
  irrfCents: number;
  /** Teto do salário de contribuição, se informado. */
  inssCeilingCents?: number | null;
}

export interface ProLaboreBreakdown {
  grossCents: number;
  inssCents: number;
  irrfCents: number;
  employerCents: number;
  netCents: number;
  /** bruto + patronal. */
  officeCostCents: number;
}

export function computeProLabore(input: ProLaboreInput): ProLaboreBreakdown {
  const { grossCents, irrfCents } = input;
  if (!Number.isInteger(grossCents) || grossCents <= 0)
    throw new PartnerRuleError("Informe o valor bruto do pró-labore.");
  if (!Number.isInteger(irrfCents) || irrfCents < 0)
    throw new PartnerRuleError("IRRF não pode ser negativo.");
  for (const rate of [input.inssRate, input.employerRate])
    if (!(rate >= 0 && rate <= 100))
      throw new PartnerRuleError("Alíquota deve ficar entre 0% e 100%.");

  const inssBase =
    input.inssCeilingCents && input.inssCeilingCents > 0
      ? Math.min(grossCents, input.inssCeilingCents)
      : grossCents;
  const inssCents = Math.round((inssBase * input.inssRate) / 100);
  const employerCents = Math.round((grossCents * input.employerRate) / 100);
  const netCents = grossCents - inssCents - irrfCents;
  if (netCents < 0)
    throw new PartnerRuleError(
      "Retenções maiores que o bruto: revise INSS e IRRF.",
    );
  return {
    grossCents,
    inssCents,
    irrfCents,
    employerCents,
    netCents,
    officeCostCents: grossCents + employerCents,
  };
}

export interface DistributionAlert {
  monthTotalCents: number;
  exceedsMonthly: boolean;
  /** 10% sobre o total do mês quando passa do limite; 0 abaixo dele. */
  retentionCents: number;
  yearTotalCents: number;
  exceedsAnnual: boolean;
}

/** Alerta com a nova distribuição somada ao que já houve no mês/ano. */
export function distributionAlert(input: {
  monthTotalBeforeCents: number;
  yearTotalBeforeCents: number;
  amountCents: number;
}): DistributionAlert {
  const monthTotalCents = input.monthTotalBeforeCents + input.amountCents;
  const yearTotalCents = input.yearTotalBeforeCents + input.amountCents;
  const exceedsMonthly = monthTotalCents > DISTRIBUTION_MONTHLY_LIMIT_CENTS;
  return {
    monthTotalCents,
    exceedsMonthly,
    retentionCents: exceedsMonthly
      ? Math.round(monthTotalCents * DISTRIBUTION_RETENTION_RATE)
      : 0,
    yearTotalCents,
    exceedsAnnual: yearTotalCents > DISTRIBUTION_ANNUAL_ALERT_CENTS,
  };
}

export interface DistributionRow {
  partnerId: number;
  /** "YYYY-MM-DD". */
  date: string;
  amountCents: number;
}

export interface PartnerMonthTotal {
  partnerId: number;
  month: string;
  amountCents: number;
  alert: DistributionAlert;
}

/** Totais por sócio e mês, com alertas acumulando o ano em ordem. */
export function aggregateDistributions(
  rows: readonly DistributionRow[],
): PartnerMonthTotal[] {
  const byKey = new Map<
    string,
    { partnerId: number; month: string; amountCents: number }
  >();
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    const key = `${row.partnerId}|${month}`;
    const current = byKey.get(key) ?? {
      partnerId: row.partnerId,
      month,
      amountCents: 0,
    };
    current.amountCents += row.amountCents;
    byKey.set(key, current);
  }
  const sorted = [...byKey.values()].sort(
    (a, b) => a.partnerId - b.partnerId || a.month.localeCompare(b.month),
  );
  const yearRunning = new Map<string, number>();
  return sorted.map((item) => {
    const yearKey = `${item.partnerId}|${item.month.slice(0, 4)}`;
    const before = yearRunning.get(yearKey) ?? 0;
    yearRunning.set(yearKey, before + item.amountCents);
    return {
      ...item,
      alert: distributionAlert({
        monthTotalBeforeCents: 0,
        yearTotalBeforeCents: before,
        amountCents: item.amountCents,
      }),
    };
  });
}

/** Lucro ainda disponível para distribuir no ano (nunca negativo). */
export function availableProfitCents(
  ytdProfitCents: number,
  ytdDistributedCents: number,
): number {
  return Math.max(0, ytdProfitCents - ytdDistributedCents);
}

export interface WithdrawalSimulation {
  cashCents: number;
  futureCommitmentsCents: number;
  taxReserveCents: number;
  operationalReserveCents: number;
  availableCents: number;
}

/** caixa disponível − compromissos futuros − reserva tributária − reserva
 * operacional. "Caixa" aqui é o resultado acumulado registrado, não saldo
 * bancário conciliado. */
export function simulateWithdrawal(input: {
  cashCents: number;
  futureCommitmentsCents: number;
  taxReserveCents: number;
  operationalReserveCents: number;
}): WithdrawalSimulation {
  const availableCents = Math.max(
    0,
    input.cashCents -
      input.futureCommitmentsCents -
      input.taxReserveCents -
      input.operationalReserveCents,
  );
  return { ...input, availableCents };
}

export function taxReserveCents(
  ownRevenueCents: number,
  percent: number,
): number {
  return Math.max(0, Math.round((ownRevenueCents * percent) / 100));
}

/** Vencimento padrão de INSS/IRRF retidos no pró-labore: dia 20 do mês
 * seguinte à competência (editável na tela). */
export function defaultGuideDueDate(competenceMonth: string): string {
  const [year, month] = competenceMonth.split("-").map(Number) as [
    number,
    number,
  ];
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-20`;
}

/** Plano vigente na competência: maior `validFrom` ≤ competência e sem
 * `validTo` anterior a ela. */
export function planForCompetence<
  T extends { validFrom: string; validTo: string | null },
>(plans: readonly T[], competenceMonth: string): T | null {
  const day = `${competenceMonth}-01`;
  return (
    [...plans]
      .filter(
        (p) =>
          p.validFrom.slice(0, 7) <= competenceMonth &&
          (!p.validTo || p.validTo >= day),
      )
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0] ?? null
  );
}
