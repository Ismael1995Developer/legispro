export const FEE_KINDS = [
  "percentual",
  "fixo",
  "recorrente",
  "hora",
  "etapa",
  "exito",
  "mista",
] as const;
export type FeeKind = (typeof FEE_KINDS)[number];

export const FEE_KIND_LABELS: Record<FeeKind, string> = {
  percentual: "Percentual sobre a causa",
  fixo: "Valor fixo",
  recorrente: "Recorrente",
  hora: "Por hora",
  etapa: "Por etapa",
  exito: "Êxito",
  mista: "Mista (fixo + percentual)",
};

/** Base do êxito — sempre escolhida, nunca assumida. */
export const SUCCESS_BASES = [
  "causa",
  "condenacao",
  "acordo",
  "proveito",
  "manual",
] as const;
export type SuccessBase = (typeof SUCCESS_BASES)[number];

export const SUCCESS_BASE_LABELS: Record<SuccessBase, string> = {
  causa: "Valor da causa",
  condenacao: "Valor da condenação",
  acordo: "Valor do acordo",
  proveito: "Proveito econômico",
  manual: "Valor informado",
};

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
  /** Nulo = honorário independente (ligado ao cliente). */
  processId: number | null;
  clientId: number | null;
  contractId: number | null;
  kind: FeeKind;
  hourlyRate: number | null;
  estimatedHours: number | null;
  stageLabel: string | null;
  successBase: SuccessBase | null;
  successBaseAmount: number | null;
  /** Condicionado ao resultado: fora da receita até ser reconhecido. */
  isContingent: boolean;
  /** Estimativa calculada (null quando falta a base — nunca assumida). */
  estimatedAmount: number | null;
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
