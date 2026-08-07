import type { AgreementStatus } from "./status";

export interface AgreementInstallmentDTO {
  id: number;
  agreementId: number;
  financialEntryId: number;
  installmentNumber: number;
  installmentTotal: number;
  amount: number;
  baseAmount: number;
  adjustmentAmount: number;
  discountAmount: number;
  isCustomized: boolean;
  customNote: string | null;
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

export interface AgreementListRow extends AgreementInstallmentDTO {
  agreementNumber: string;
  type: "receita" | "despesa";
  clientId: number;
  clientName: string;
  company: string | null;
  processId: number | null;
  processNumber: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
}

export interface AgreementTotals {
  previsto: number;
  pago: number;
  pendente: number;
  atrasado: number;
}

export interface AgreementListResult {
  rows: AgreementListRow[];
  totals: AgreementTotals;
  total: number;
  page: number;
  pageSize: number;
}
