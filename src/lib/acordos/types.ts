import type { AgreementAggregateStatus, AgreementStatus } from "./status";

export interface AgreementInstallmentDTO {
  id: number;
  agreementId: number;
  financialEntryId: number;
  installmentNumber: number;
  installmentTotal: number;
  /** Valor do acordo desta parcela (bruto) = baseAmount+adjustmentAmount-discountAmount. */
  amount: number;
  baseAmount: number;
  adjustmentAmount: number;
  discountAmount: number;
  isCustomized: boolean;
  customNote: string | null;
  /** Honorários contratuais (parte do escritório). */
  feeAmount: number;
  /** Honorários sucumbenciais (parte do escritório). */
  succumbencyFeeAmount: number;
  /** Derivado: amount - feeAmount - succumbencyFeeAmount. Nunca é receita do
   * escritório — é o valor repassado ao cliente (ver ClientCaseReceipt). */
  clientAmount: number;
  dueDate: string;
  paidAt: string | null;
  paidAmount: number | null;
  canceledAt: string | null;
  status: AgreementStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AgreementDTO {
  id: number;
  agreementNumber: string;
  type: "receita" | "despesa";
  notes: string | null;
  clientId: number;
  clientName: string;
  company: string | null;
  processId: number | null;
  processNumber: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
  createdAt: string;
  updatedAt: string;
  installments: AgreementInstallmentDTO[];
}

/** Uma linha da listagem de Acordos = UM acordo (agrupando todas as suas
 * parcelas). Os números aqui são agregados; as parcelas em si só são
 * buscadas sob demanda, ao expandir a linha (GET /api/painel/acordos/:id). */
export interface AgreementSummaryRow {
  id: number;
  agreementNumber: string;
  type: "receita" | "despesa";
  clientId: number;
  clientName: string;
  company: string | null;
  processId: number | null;
  processNumber: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
  createdAt: string;
  updatedAt: string;
  /** Total de parcelas do acordo (inclui canceladas). */
  installmentCount: number;
  /** Quantas parcelas já foram pagas. */
  paidCount: number;
  /** Soma do valor das parcelas ativas (exclui canceladas). */
  totalAmount: number;
  /** Soma do valor efetivamente recebido nas parcelas pagas. */
  paidAmount: number;
  /** Vencimento da próxima parcela ainda não paga/cancelada, ou `null`
   * quando não há nenhuma (acordo quitado ou totalmente cancelado). */
  nextDueDate: string | null;
  status: AgreementAggregateStatus;
}

export interface AgreementTotals {
  previsto: number;
  pago: number;
  pendente: number;
  atrasado: number;
}

/** Indicadores da listagem de Acordos, sempre separados por natureza
 * financeira (nunca um total bruto misturando os dois) — ver
 * `office-revenue.ts`. `office` = honorários contratuais + sucumbenciais
 * (receita real do escritório); `client` = restante, repassado ao cliente. */
export interface AgreementSplitTotals {
  office: AgreementTotals;
  client: AgreementTotals;
}

export interface AgreementPeriod {
  /** 1-12, ou null quando o período é o ano inteiro. */
  month: number | null;
  year: number;
}

export interface AgreementListResult {
  rows: AgreementSummaryRow[];
  totals: AgreementSplitTotals;
  total: number;
  page: number;
  pageSize: number;
  /** Período efetivamente usado para calcular `totals` (eco do backend —
   * evita divergência entre o relógio do cliente e o do servidor). */
  period: AgreementPeriod;
}
