/**
 * Tipos compartilhados do módulo de Processos (ERP — Fase D).
 * Os tipos de entrada (create/update) são inferidos dos schemas Zod em
 * `./validation`. O status do prazo é derivado em `./deadline-status`.
 */

import type { Deadline, Hearing, Process } from "@prisma/client";
import type { DeadlineStatus } from "./deadline-status";
import type { TagRefDTO } from "@/lib/tags/types";

export const PROCESS_AREAS = [
  "civil",
  "trabalhista",
  "penal",
  "previdenciario",
  "familia",
  "empresarial",
  "criminal",
  "outros",
] as const;
export type ProcessArea = (typeof PROCESS_AREAS)[number];

export const PROCESS_STATUSES = [
  "pre_protocolo",
  "em_andamento",
  "suspenso",
  "arquivado",
  "finalizado",
] as const;
export type ProcessStatus = (typeof PROCESS_STATUSES)[number];

export const PROCESS_PRIORITIES = [
  "baixa",
  "normal",
  "alta",
  "urgente",
] as const;
export type ProcessPriority = (typeof PROCESS_PRIORITIES)[number];

export const HEARING_STATUSES = [
  "agendada",
  "realizada",
  "adiada",
  "cancelada",
] as const;
export type HearingStatus = (typeof HEARING_STATUSES)[number];

export const HEARING_TYPES = [
  "Conciliação",
  "Instrução",
  "UNA",
  "Julgamento",
  "Outra",
] as const;

/** Processo serializado (datas ISO) + nomes de joins úteis para a UI. */
export interface AdversePartyRefDTO {
  id: number;
  name: string;
  type: string;
  document: string | null;
}

/** `claimValue` é Decimal no banco; vira `number | null` aqui — a conversão
 * acontece no repositório. */
export interface ProcessDTO
  extends Omit<Process, "createdAt" | "updatedAt" | "claimValue"> {
  claimValue: number | null;
  createdAt: string;
  updatedAt: string;
  clientName?: string | null;
  responsibleLawyerName?: string | null;
  /** A5.1A: nome do departamento responsável. */
  departmentName?: string | null;
  adverseParties?: AdversePartyRefDTO[];
  tags?: TagRefDTO[];
}

export interface DeadlineDTO
  extends Omit<
    Deadline,
    "dueDate" | "completedAt" | "createdAt" | "updatedAt"
  > {
  dueDate: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Derivado de dueDate/completedAt (não persistido). */
  status: DeadlineStatus;
  responsibleName?: string | null;
}

export interface HearingDTO
  extends Omit<Hearing, "date" | "createdAt" | "updatedAt"> {
  date: string;
  createdAt: string;
  updatedAt: string;
  responsibleName?: string | null;
}

export interface ProcessDetailDTO extends ProcessDTO {
  deadlines: DeadlineDTO[];
  hearings: HearingDTO[];
}

export interface ProcessListFilters {
  q?: string;
  clientId?: number;
  area?: string;
  status?: string;
  createdFrom?: string;
  createdTo?: string;
  page?: number;
  /** Usado pelo seletor de processo (Acordos): oculta arquivados por padrão,
   * sem afetar a listagem normal de Processos. Ignorado se `status` já foi informado. */
  excludeArchived?: boolean;
  /** Filtra processos que tenham QUALQUER uma destas tags. */
  tagIds?: number[];
  /** A5.1A: departamento responsável e usuário responsável. */
  departmentId?: number;
  responsibleLawyerId?: number;
}

export interface ProcessListRow {
  id: number;
  /** Null enquanto status = "pre_protocolo" (contrato assinado, inicial
   * ainda não protocolada) — ver Épico Pré-processo. */
  processNumber: string | null;
  clientId: number;
  clientName: string | null;
  area: string;
  status: string;
  priority: string;
  responsibleLawyerName: string | null;
  /** A5.1A */
  responsibleLawyerId: number | null;
  departmentId: number | null;
  departmentName: string | null;
  tags: TagRefDTO[];
  createdAt: string;
}

export interface ProcessListStats {
  total: number;
  emAndamento: number;
  arquivado: number;
  finalizado: number;
}

export interface ProcessListResult {
  total: number;
  page: number;
  pageSize: number;
  stats: ProcessListStats;
  processes: ProcessListRow[];
}
