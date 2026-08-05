/**
 * Agregação do dashboard do painel (ERP — Fase G). Reúne KPIs, resumo
 * financeiro e listas curtas (prazos, audiências, agendamentos, leads) em uma
 * única chamada, com queries eficientes (count/aggregate + finds pequenos).
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { computeDeadlineStatus } from "@/lib/processos/deadline-status";
import { startOfToday, addDays } from "./date";
import type { DashboardData, DashboardFinance } from "./types";

async function sumAmount(
  where: Prisma.FinancialEntryWhereInput,
): Promise<number> {
  const r = await prisma.financialEntry.aggregate({
    _sum: { amount: true },
    where,
  });
  return r._sum.amount ?? 0;
}

async function computeFinance(): Promise<DashboardFinance> {
  const [aReceber, receitasPagas, aPagar, despesasPagas] = await Promise.all([
    sumAmount({ type: "receita", paidAt: null, canceledAt: null }),
    prisma.financialEntry.findMany({
      where: { type: "receita", paidAt: { not: null }, canceledAt: null },
      select: { amount: true, paidAmount: true },
    }),
    sumAmount({ type: "despesa", paidAt: null, canceledAt: null }),
    prisma.financialEntry.findMany({
      where: { type: "despesa", paidAt: { not: null }, canceledAt: null },
      select: { amount: true, paidAmount: true },
    }),
  ]);
  const recebido = receitasPagas.reduce(
    (total, entry) => total + (entry.paidAmount ?? entry.amount),
    0,
  );
  const despesaPaga = despesasPagas.reduce(
    (total, entry) => total + (entry.paidAmount ?? entry.amount),
    0,
  );
  return { aReceber, recebido, aPagar, saldo: recebido - despesaPaga };
}

const processSelect = {
  select: {
    processNumber: true,
    client: { select: { name: true } },
  },
} satisfies Prisma.ProcessDefaultArgs;

export async function getDashboard(): Promise<DashboardData> {
  const now = new Date();
  const today = startOfToday(now);
  const endToday = addDays(today, 1);
  const in7 = addDays(today, 7);
  const in30 = addDays(today, 30);
  const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const notWon = { notIn: ["GANHO", "PERDIDO"] };

  const [
    clientesAtivos,
    processosAtivos,
    prazos7dias,
    prazosVencidos,
    audienciasProximas,
    leadsQuentes,
    agendamentosNovos,
    finance,
    prazos,
    audiencias,
    bookings,
    leads,
    prazosHoje,
    audienciasHoje,
    atendimentosHoje,
    mesClientes,
    mesAtendimentos,
    mesRecebido,
  ] = await Promise.all([
    prisma.client.count({ where: { isActive: true } }),
    prisma.process.count({ where: { status: "em_andamento" } }),
    prisma.deadline.count({
      where: { completedAt: null, dueDate: { gte: today, lte: in7 } },
    }),
    prisma.deadline.count({
      where: { completedAt: null, dueDate: { lt: today } },
    }),
    prisma.hearing.count({
      where: { status: "agendada", date: { gte: today, lte: in30 } },
    }),
    prisma.lead.count({
      where: { temperature: "hot", isBot: false, status: notWon },
    }),
    prisma.booking.count({ where: { status: "NOVO" } }),
    computeFinance(),
    prisma.deadline.findMany({
      where: { completedAt: null },
      orderBy: { dueDate: "asc" },
      take: 6,
      include: { process: processSelect },
    }),
    prisma.hearing.findMany({
      where: { status: "agendada", date: { gte: today } },
      orderBy: { date: "asc" },
      take: 5,
      include: { process: processSelect },
    }),
    prisma.booking.findMany({
      where: { status: "NOVO" },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.lead.findMany({
      where: { temperature: "hot", isBot: false, status: notWon },
      orderBy: { lastSeenAt: "desc" },
      take: 5,
    }),
    prisma.deadline.count({
      where: { completedAt: null, dueDate: { gte: today, lt: endToday } },
    }),
    prisma.hearing.count({
      where: { status: "agendada", date: { gte: today, lt: endToday } },
    }),
    prisma.attendance.count({ where: { createdAt: { gte: today } } }),
    prisma.client.count({ where: { createdAt: { gte: startMonth } } }),
    prisma.attendance.count({ where: { createdAt: { gte: startMonth } } }),
    prisma.financialEntry.findMany({
      where: {
        type: "receita",
        paidAt: { gte: startMonth },
        canceledAt: null,
      },
      select: { amount: true, paidAmount: true },
    }),
  ]);

  return {
    kpis: {
      clientesAtivos,
      processosAtivos,
      prazos7dias,
      prazosVencidos,
      audienciasProximas,
      leadsQuentes,
      agendamentosNovos,
    },
    finance,
    proximosPrazos: prazos.map((d) => ({
      id: d.id,
      title: d.title,
      dueDate: d.dueDate.toISOString(),
      status: computeDeadlineStatus(d.dueDate, d.completedAt, now),
      processId: d.processId,
      processNumber: d.process.processNumber,
      clientName: d.process.client?.name ?? null,
    })),
    proximasAudiencias: audiencias.map((h) => ({
      id: h.id,
      date: h.date.toISOString(),
      type: h.type,
      processId: h.processId,
      processNumber: h.process.processNumber,
      clientName: h.process.client?.name ?? null,
    })),
    agendamentosRecentes: bookings.map((b) => ({
      id: b.id,
      clientName: b.clientName,
      area: b.area,
      preferredDate: b.preferredDate,
      preferredTime: b.preferredTime,
      createdAt: b.createdAt.toISOString(),
    })),
    leadsQuentes: leads.map((l) => ({
      id: l.id,
      name: l.name,
      temperature: l.temperature,
      score: l.score,
      area: l.declaredArea ?? l.inferredArea ?? null,
      lastSeenAt: l.lastSeenAt.toISOString(),
    })),
    foco: {
      prazos: prazosHoje,
      audiencias: audienciasHoje,
      atendimentos: atendimentosHoje,
    },
    mes: {
      novosClientes: mesClientes,
      atendimentos: mesAtendimentos,
      recebido: mesRecebido.reduce(
        (total, entry) => total + (entry.paidAmount ?? entry.amount),
        0,
      ),
    },
  };
}
