/**
 * Tipos do dashboard do painel (ERP — Fase G). Agrega KPIs e listas dos
 * módulos existentes (Clientes/Processos/Financeiro/CRM/Agendamentos).
 */

import type { DeadlineStatus } from "@/lib/processos/deadline-status";

export interface DashboardKpis {
  clientesAtivos: number;
  processosAtivos: number;
  prazos7dias: number;
  prazosVencidos: number;
  audienciasProximas: number;
  leadsQuentes: number;
  agendamentosNovos: number;
}

export interface DashboardFinance {
  aReceber: number;
  recebido: number;
  aPagar: number;
  saldo: number;
}

export interface DashboardDeadlineItem {
  id: number;
  title: string;
  dueDate: string;
  status: DeadlineStatus;
  processId: number;
  processNumber: string;
  clientName: string | null;
}

export interface DashboardHearingItem {
  id: number;
  date: string;
  type: string;
  processId: number;
  processNumber: string;
  clientName: string | null;
}

export interface DashboardBookingItem {
  id: number;
  clientName: string;
  area: string | null;
  preferredDate: string;
  preferredTime: string;
  createdAt: string;
}

export interface DashboardLeadItem {
  id: number;
  name: string | null;
  temperature: string;
  score: number;
  area: string | null;
  lastSeenAt: string;
}

export interface DashboardFoco {
  prazos: number;
  audiencias: number;
  atendimentos: number;
}

export interface DashboardMes {
  novosClientes: number;
  atendimentos: number;
  recebido: number;
}

export interface DashboardData {
  kpis: DashboardKpis;
  finance: DashboardFinance;
  foco: DashboardFoco;
  mes: DashboardMes;
  proximosPrazos: DashboardDeadlineItem[];
  proximasAudiencias: DashboardHearingItem[];
  agendamentosRecentes: DashboardBookingItem[];
  leadsQuentes: DashboardLeadItem[];
}
