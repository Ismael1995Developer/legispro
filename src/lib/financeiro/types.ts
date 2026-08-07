/**
 * Tipos compartilhados do módulo Financeiro (ERP — Fase E).
 * Entradas (create/update) inferidas dos schemas Zod em `./validation`.
 */

import type { FinancialEntry } from "@prisma/client";
import type { EntryStatus } from "./entry-status";

export const ENTRY_TYPES = ["receita", "despesa"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export const RECEITA_CATEGORIES = [
  "honorarios_contratuais",
  "honorarios_sucumbenciais",
  "honorarios_exito",
  "consulta",
  "outros",
] as const;

export const DESPESA_CATEGORIES = [
  "custas_processuais",
  "deslocamento",
  "materiais",
  "salarios",
  "aluguel",
  "impostos",
  "outros",
] as const;

export const PAYMENT_METHODS = [
  "pix",
  "transferencia",
  "dinheiro",
  "boleto",
  "cartao",
  "cheque",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Lançamento serializado (datas ISO) + status derivado e joins úteis.
 * `amount`/`paidAmount` são Decimal no banco (evita erro de arredondamento)
 * mas viram `number` aqui — a conversão acontece no repositório. */
export interface EntryDTO
  extends Omit<
    FinancialEntry,
    | "dueDate"
    | "paidAt"
    | "canceledAt"
    | "createdAt"
    | "updatedAt"
    | "amount"
    | "paidAmount"
  > {
  amount: number;
  paidAmount: number | null;
  dueDate: string;
  paidAt: string | null;
  canceledAt: string | null;
  createdAt: string;
  updatedAt: string;
  status: EntryStatus;
  clientName?: string | null;
  processNumber?: string | null;
}

export interface EntryListFilters {
  q?: string;
  type?: EntryType;
  status?: EntryStatus | "aberto";
  clientId?: number;
  from?: string;
  to?: string;
  page?: number;
}

/** Visão de caixa (somatórios globais). */
export interface FinanceSummary {
  aReceber: number;
  recebido: number;
  aPagar: number;
  pago: number;
  saldo: number;
}

export interface EntryListResult {
  total: number;
  page: number;
  pageSize: number;
  summary: FinanceSummary;
  entries: EntryDTO[];
}

/** Detalhe: o lançamento + as parcelas do mesmo título (se houver). */
export interface EntryDetailResult {
  entry: EntryDTO;
  title: EntryDTO[];
}
