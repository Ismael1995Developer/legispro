/** Tipos e helpers da tela de sócios (cliente). */
import {
  computeProLabore,
  distributionAlert,
  toCents,
  type ProLaboreBreakdown,
} from "@/lib/socios/rules";

export interface PartnerPlanView {
  id: number;
  mode: "fixo" | "percentual_referencia" | string;
  amount: number | null;
  referencePercent: number | null;
  referenceLabel: string | null;
  inssRate: number;
  employerRate: number;
  validFrom: string;
  validTo: string | null;
}

export interface PartnerView {
  id: number;
  name: string;
  userId: number | null;
  sharePercent: number;
  startDate: string | null;
  endDate: string | null;
  plans: PartnerPlanView[];
}

export interface PartnerSettingsView {
  structure: "individual" | "unipessoal" | "multiplos" | string;
  operationalReserveAmount: number;
  taxReservePercent: number;
  marginTargetPercent: number | null;
  inssCeiling: number | null;
}

export interface PartnersSummaryView {
  year: string;
  proLabore: {
    partnerId: number;
    competenceMonth: string;
    gross: number;
    employerCharge: number;
    net: number;
  }[];
  distributions: {
    partnerId: number;
    month: string;
    amount: number;
    exceedsMonthly: boolean;
    retention: number;
    yearTotal: number;
    exceedsAnnual: boolean;
  }[];
  profit: {
    ytdProfit: number;
    distributed: number;
    available: number;
    margin: number | null;
    marginTarget: number | null;
  };
  withdrawal: {
    cash: number;
    futureCommitments: number;
    taxReserve: number;
    operationalReserve: number;
    available: number;
  };
}

export const STRUCTURE_LABELS: Record<string, string> = {
  individual: "Advogado(a) individual",
  unipessoal: "Sociedade unipessoal",
  multiplos: "Sociedade com vários sócios",
};

export function currentPlan(partner: PartnerView): PartnerPlanView | null {
  return partner.plans.find((p) => !p.validTo) ?? null;
}

/** Prévia do pró-labore; `null` enquanto o bruto não é válido. */
export function previewProLabore(input: {
  gross: number;
  irrf: number;
  plan: PartnerPlanView | null;
  inssCeiling: number | null;
}): ProLaboreBreakdown | null {
  try {
    return computeProLabore({
      grossCents: toCents(input.gross),
      irrfCents: toCents(input.irrf),
      inssRate: input.plan?.inssRate ?? 11,
      employerRate: input.plan?.employerRate ?? 20,
      inssCeilingCents: input.inssCeiling ? toCents(input.inssCeiling) : null,
    });
  } catch {
    return null;
  }
}

/** Prévia do alerta da distribuição com o que o sócio já recebeu no mês/ano. */
export function previewDistributionAlert(
  summary: PartnersSummaryView | null,
  partnerId: number,
  date: string,
  amount: number,
) {
  if (
    !summary ||
    !partnerId ||
    !date ||
    !(amount > 0) ||
    !date.startsWith(summary.year)
  )
    return null;
  const mine = summary.distributions.filter((d) => d.partnerId === partnerId);
  const month = date.slice(0, 7);
  return distributionAlert({
    monthTotalBeforeCents: toCents(
      mine.find((d) => d.month === month)?.amount ?? 0,
    ),
    yearTotalBeforeCents: toCents(mine.reduce((s, d) => s + d.amount, 0)),
    amountCents: toCents(amount),
  });
}
