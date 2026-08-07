export const FEE_KINDS = ["percentual", "fixo", "recorrente"] as const;
export type FeeKind = (typeof FEE_KINDS)[number];

export const RECURRING_FREQUENCIES = [
  "semanal",
  "quinzenal",
  "mensal",
  "bimestral",
  "trimestral",
  "semestral",
  "anual",
  "personalizada",
] as const;
export type RecurringFrequency = (typeof RECURRING_FREQUENCIES)[number];

export interface FeeConfigurationDTO {
  id: number;
  processId: number;
  kind: FeeKind;
  percentage: number | null;
  /** Prévia calculada (valor da causa × percentual) — só leitura. */
  percentagePreview: number | null;
  fixedAmount: number | null;
  fixedPaymentPlan: string | null;
  recurringAmount: number | null;
  recurringFrequency: RecurringFrequency | null;
  recurringStartDate: string | null;
  recurringEndDate: string | null;
  recurringOccurrences: number | null;
  recurringDueDay: number | null;
  recurringAutoRenew: boolean;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export const SUCCUMBENCY_BASE_TYPES = [
  "valor_causa",
  "valor_condenacao",
  "valor_acordo",
  "manual",
] as const;
export type SuccumbencyBaseType = (typeof SUCCUMBENCY_BASE_TYPES)[number];

export const SUCCUMBENCY_STATUSES = [
  "nao_definido",
  "estimado",
  "deferido",
  "em_cobranca",
  "recebido",
  "cancelado",
] as const;
export type SuccumbencyStatus = (typeof SUCCUMBENCY_STATUSES)[number];

export interface SuccumbencyFeeDTO {
  processId: number;
  hasProvision: boolean;
  type: "fixo" | "percentual" | null;
  fixedAmount: number | null;
  percentage: number | null;
  baseType: SuccumbencyBaseType | null;
  manualBaseAmount: number | null;
  /** Valor da base resolvida (valor da causa / dos acordos / manual). */
  resolvedBaseAmount: number;
  estimatedAmount: number | null;
  definedAmount: number | null;
  definedAt: string | null;
  status: SuccumbencyStatus;
  notes: string | null;
  updatedAt: string;
}
