/**
 * Tipos compartilhados do módulo de Clientes (ERP — Fase C).
 * Os tipos de entrada (create/update) são inferidos dos schemas Zod em
 * `./validation` para manter validação e tipos em uma única fonte.
 */

import type { Client } from "@prisma/client";

export type ClientType = "PF" | "PJ";

export const CLIENT_TYPES: ClientType[] = ["PF", "PJ"];

export type Gender = "M" | "F" | "O";

export type MaritalStatus =
  | "solteiro"
  | "casado"
  | "divorciado"
  | "viuvo"
  | "uniao_estavel";

export const MARITAL_STATUSES: MaritalStatus[] = [
  "solteiro",
  "casado",
  "divorciado",
  "viuvo",
  "uniao_estavel",
];

/** Registro de cliente serializado para a UI (datas em ISO string). */
export interface ClientDTO
  extends Omit<
    Client,
    "createdAt" | "updatedAt" | "lgpdConsentAt" | "marketingConsentAt"
  > {
  createdAt: string;
  updatedAt: string;
  lgpdConsentAt: string | null;
  marketingConsentAt: string | null;
}

/** Filtros aceitos pela listagem paginada. */
export interface ClientListFilters {
  q?: string;
  type?: ClientType;
  isActive?: boolean;
  createdFrom?: string;
  createdTo?: string;
  page?: number;
}

export interface ClientListStats {
  total: number;
  pf: number;
  pj: number;
  inactive: number;
  /** Clientes do escritório sem nenhum processo vinculado. */
  withoutProcess: number;
}

export interface ClientListResult {
  total: number;
  page: number;
  pageSize: number;
  stats: ClientListStats;
  clients: ClientDTO[];
}
