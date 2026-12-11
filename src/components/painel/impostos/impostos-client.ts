/** Tipos e helpers da tela de impostos (cliente). */
import { displayedTax, rbt12Window } from "@/lib/tributario/simples";
import { toCents } from "@/lib/socios/rules";

export interface TaxProfileView {
  id: number;
  regime: string;
  mode: string;
  uf: string | null;
  municipality: string | null;
  ibsCbsCollection: string;
  ibsCbsRatePercent: number | null;
  reservePercent: number | null;
  art127Eligible: boolean;
  art127ConfirmedAt: string | null;
  art127ValidFrom: string | null;
  art127ValidTo: string | null;
  openedAt: string | null;
  priorMonthlyRevenue: Record<string, number> | null;
  validFrom: string;
  validTo: string | null;
}

export interface AssessmentView {
  id: number;
  periodMonth: string;
  mode: string;
  status: "aberto" | "fechado" | string;
  revenueBase: number;
  rbt12: number | null;
  effectiveRate: number | null;
  estimatedAmount: number | null;
  assessedAmount: number | null;
  dueDate: string | null;
  paymentEntryId: number | null;
  closedAt: string | null;
  reopenReason: string | null;
  reasons: string[];
}

export type PreviewView =
  | { status: "sem_perfil"; periodMonth: string; reason: string }
  | {
      status: "ok";
      periodMonth: string;
      mode: string;
      regime: string;
      revenue: number;
      rbt12: number | null;
      effectiveRate: number | null;
      estimated: number | null;
      reasons: string[];
      transitionEntryIds: number[];
    };

export interface TransitionCandidateView {
  id: number;
  description: string;
  dueDate: string;
  competence: string;
  amount: number;
  officeAmount: number;
  previouslyTaxed: boolean;
}

export interface ProfileFormState {
  regime: string;
  mode: string;
  reservePercent: string;
  ibsCbsCollection: string;
  ibsCbsRatePercent: string;
  art127Eligible: boolean;
  art127ConfirmedAt: string;
  art127ValidFrom: string;
  art127ValidTo: string;
  openedAt: string;
  validFrom: string;
  /** "AAAA-MM" → valor informado pelo contador (0 = não informado). */
  priorMonthlyRevenue: Record<string, number>;
}

export function emptyProfileForm(
  validFrom: string,
  current?: TaxProfileView | null,
): ProfileFormState {
  return {
    regime: current?.regime ?? "simples_iv",
    mode: current?.mode ?? "reserva_percentual",
    reservePercent:
      current?.reservePercent != null ? String(current.reservePercent) : "",
    ibsCbsCollection: current?.ibsCbsCollection ?? "a_confirmar",
    ibsCbsRatePercent:
      current?.ibsCbsRatePercent != null
        ? String(current.ibsCbsRatePercent)
        : "",
    art127Eligible: current?.art127Eligible ?? false,
    art127ConfirmedAt: current?.art127ConfirmedAt ?? "",
    art127ValidFrom: current?.art127ValidFrom ?? "",
    art127ValidTo: current?.art127ValidTo ?? "",
    openedAt: current?.openedAt ?? "",
    validFrom,
    priorMonthlyRevenue: { ...(current?.priorMonthlyRevenue ?? {}) },
  };
}

/** Meses do RBT12 do primeiro período do perfil (o contador informa os que
 * o sistema não tem). */
export function priorRevenueMonths(validFrom: string): string[] {
  return /^\d{4}-\d{2}/.test(validFrom)
    ? rbt12Window(validFrom.slice(0, 7))
    : [];
}

export function profilePayload(form: ProfileFormState) {
  const prior = Object.fromEntries(
    Object.entries(form.priorMonthlyRevenue).filter(
      ([, v]) => Number.isFinite(v) && v > 0,
    ),
  );
  return {
    regime: form.regime,
    mode: form.mode,
    ibsCbsCollection: form.ibsCbsCollection,
    reservePercent: form.reservePercent,
    ibsCbsRatePercent: form.ibsCbsRatePercent,
    art127Eligible: form.art127Eligible,
    art127ConfirmedAt: form.art127Eligible ? form.art127ConfirmedAt : "",
    art127ValidFrom: form.art127Eligible ? form.art127ValidFrom : "",
    art127ValidTo: form.art127Eligible ? form.art127ValidTo : "",
    openedAt: form.openedAt,
    validFrom: form.validFrom,
    ...(Object.keys(prior).length > 0 ? { priorMonthlyRevenue: prior } : {}),
  };
}

/** Valor do mês exibido: apurado › estimado (o pago fica no título). */
export function assessmentShown(
  a: Pick<AssessmentView, "assessedAmount" | "estimatedAmount">,
) {
  const shown = displayedTax({
    paidCents: null,
    assessedCents: a.assessedAmount == null ? null : toCents(a.assessedAmount),
    estimatedCents:
      a.estimatedAmount == null ? null : toCents(a.estimatedAmount),
  });
  return {
    source: shown.source,
    amount: shown.cents == null ? null : shown.cents / 100,
  };
}

export function formatRate(rate: number | null): string {
  if (rate == null) return "—";
  return `${(rate * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

export function monthLabel(periodMonth: string): string {
  return `${periodMonth.slice(5, 7)}/${periodMonth.slice(0, 4)}`;
}
