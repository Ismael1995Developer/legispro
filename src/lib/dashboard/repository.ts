import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { computeDeadlineStatus } from "@/lib/processos/deadline-status";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { decimalToNumberOrNull, decimalToNumber, sumMoney } from "@/lib/money";
import {
  officeRevenueAmount,
  officeRevenueAmountRelation,
  officeRevenuePaidAmount,
  openFraction,
} from "@/lib/financeiro/office-revenue";
import {
  openBalanceWhere,
  sumOpenBalance,
} from "@/lib/financeiro/payment-where";
import {
  DASHBOARD_TIME_ZONE,
  dashboardPeriods,
  toDateOnlyRange,
  type DashboardPeriods,
} from "./date";
import type { DashboardData, DashboardFinance } from "./types";
import {
  FULL_ACCESS,
  dashboardWhere,
  legalActionWhere,
  type DashboardAccess,
} from "./access";
import {
  clientAccessOf,
  visibleClientIds,
} from "@/lib/processos/client-visibility";
import { refreshGoogleShadowsIfStale } from "@/lib/agenda/google-pull";
import {
  hearingCandidateScope,
  listHearingCandidates,
} from "@/lib/publicacoes/hearing-candidates";

/** Categorias de compromisso que não têm tabela própria (só AgendaEvent). */
const COMPROMISSO_CATEGORIES = new Set(["REUNIAO", "PERICIA", "OUTRO"]);

export interface AgendaEventCounts {
  prazosHoje: number;
  audienciasHoje: number;
  agendamentosHoje: number;
  compromissosHoje: number;
  prazos7dias: number;
  audiencias30dias: number;
}

/**
 * Conta os eventos da Agenda (criados aqui ou vindos do Google) por
 * categoria e janela (Feature-025.8, da Karine). Função pura — o Dashboard
 * contava só as tabelas de prazo/audiência/agendamento, enquanto o link de
 * cada card abre a Agenda, que mostra também esses eventos: o número não
 * batia com a lista.
 */
export function countAgendaEvents(
  rows: { category: string; start: Date }[],
  periods: Pick<
    DashboardPeriods,
    "todayStart" | "tomorrowStart" | "next7Start" | "next30Start"
  >,
): AgendaEventCounts {
  const counts: AgendaEventCounts = {
    prazosHoje: 0,
    audienciasHoje: 0,
    agendamentosHoje: 0,
    compromissosHoje: 0,
    prazos7dias: 0,
    audiencias30dias: 0,
  };
  for (const { category, start } of rows) {
    const t = start.getTime();
    if (t < periods.todayStart.getTime()) continue;
    const today = t < periods.tomorrowStart.getTime();
    const in7 = t < periods.next7Start.getTime();
    const in30 = t < periods.next30Start.getTime();
    if (category === "PRAZO") {
      if (today) counts.prazosHoje++;
      if (in7) counts.prazos7dias++;
    } else if (category === "AUDIENCIA") {
      if (today) counts.audienciasHoje++;
      if (in30) counts.audiencias30dias++;
    } else if (category === "AGENDAMENTO") {
      if (today) counts.agendamentosHoje++;
    } else if (COMPROMISSO_CATEGORIES.has(category) && today) {
      counts.compromissosHoje++;
    }
  }
  return counts;
}

/**
 * Fase 1.2C — `tenantId` sempre o PRIMEIRO campo do `where`, nunca opcional:
 * cada chamada abaixo já garantia `type`/`paidAt`/`canceledAt` explicitamente,
 * agora soma `tenantId` da mesma forma. Nenhum cálculo de receita/despesa
 * (`officeRevenueAmount`/`officeRevenuePaidAmount`) foi alterado.
 */
export async function computeDashboardFinance(
  periods: DashboardPeriods,
  tenantId: string,
): Promise<DashboardFinance> {
  // `paidAt` é dia civil (date-only): recortar pela meia-noite de São Paulo
  // jogava o legado gravado às 00:00Z do dia 1º no mês anterior (Feature-031.3).
  const paidThisMonth = toDateOnlyRange({
    gte: periods.monthStart,
    lt: periods.nextMonthStart,
  });
  // Receita própria do escritório: parcelas de acordo com repasse ao cliente
  // têm `amount` bruto (o valor do acordo) — só honorários + honorários
  // sucumbenciais contam como receita (ver officeRevenueAmount). Por isso
  // aReceber/vencido usam findMany + redução em vez de `sumAmount` (aggregate
  // não sabe distinguir bruto de receita real).
  const [receitasAbertas, receitasPagas, aPagar, despesasPagas, vencidas] =
    await Promise.all([
      // Em aberto = sem baixa OU baixa parcial (o saldo continua a receber),
      // como no Financeiro. Antes `paidAt: null` deixava o saldo de um
      // pagamento parcial de fora (R$ 1.000 com R$ 400 pagos aparecia R$ 0).
      prisma.financialEntry.findMany({
        where: {
          tenantId,
          type: "receita",
          canceledAt: null,
          ...openBalanceWhere(),
        },
        select: {
          amount: true,
          paidAt: true,
          paidAmount: true,
          ...officeRevenueAmountRelation,
        },
      }),
      prisma.financialEntry.findMany({
        where: {
          tenantId,
          type: "receita",
          paidAt: paidThisMonth,
          canceledAt: null,
        },
        select: {
          amount: true,
          paidAmount: true,
          ...officeRevenueAmountRelation,
        },
      }),
      sumOpenBalance({ tenantId, type: "despesa", canceledAt: null }),
      prisma.financialEntry.findMany({
        where: {
          tenantId,
          type: "despesa",
          paidAt: paidThisMonth,
          canceledAt: null,
        },
        select: { amount: true, paidAmount: true },
      }),
      prisma.financialEntry.findMany({
        where: {
          tenantId,
          type: "receita",
          canceledAt: null,
          dueDate: { lt: periods.todayStart },
          ...openBalanceWhere(),
        },
        select: {
          amount: true,
          paidAt: true,
          paidAmount: true,
          ...officeRevenueAmountRelation,
        },
      }),
    ]);
  // `sumMoney` arredonda cada parcela ao centavo e soma em centavos inteiros,
  // a mesma regra do Financeiro (as telas não divergem em centavos).
  const openRevenue = (entry: (typeof receitasAbertas)[number]) =>
    officeRevenueAmount(entry) * openFraction(entry);
  const aReceber = sumMoney(receitasAbertas, openRevenue);
  const recebido = sumMoney(receitasPagas, officeRevenuePaidAmount);
  const despesaPaga = sumMoney(
    despesasPagas,
    (entry) =>
      decimalToNumberOrNull(entry.paidAmount) ?? decimalToNumber(entry.amount),
  );
  const vencido = sumMoney(vencidas, openRevenue);
  return {
    aReceber,
    recebido,
    aPagar,
    saldo: recebido - despesaPaga,
    vencido,
  };
}

const processSelect = {
  select: {
    processNumber: true,
    client: { select: { id: true, name: true } },
  },
} satisfies Prisma.ProcessDefaultArgs;

/** A5.1B: contagem/lista só com acesso ao recurso; sem acesso, zero/vazio. */
const count = <W>(where: W | null, run: (where: W) => Promise<number>) =>
  where === null ? Promise.resolve(0) : run(where);
const list = <W, T>(where: W | null, run: (where: W) => Promise<T[]>) =>
  where === null ? Promise.resolve([] as T[]) : run(where);

const EMPTY_FINANCE: DashboardFinance = {
  aReceber: 0,
  recebido: 0,
  aPagar: 0,
  saldo: 0,
  vencido: 0,
};

export async function getDashboard(
  tenantId: string,
  now = new Date(),
  /** A5.1B: permissão e escopo de quem vê; omitido = escritório inteiro. */
  access: DashboardAccess = FULL_ACCESS,
): Promise<DashboardData> {
  const W = dashboardWhere(access);
  // Espelho de prazo de ação: só com a AÇÃO (e o processo dela) no escopo.
  const agendaWithAction = (
    where: Prisma.AgendaEventWhereInput | null,
  ): Prisma.AgendaEventWhereInput | null => {
    if (where === null || !access.actions) return null;
    const action = legalActionWhere({}, access);
    if (!Object.keys(action).length) return where;
    return { AND: [where, { legalAction: action }] };
  };
  const periods = dashboardPeriods(now);
  const todayRange = {
    gte: periods.todayStart,
    lt: periods.tomorrowStart,
  };
  const monthRange = {
    gte: periods.monthStart,
    lt: periods.nextMonthStart,
  };
  const activeAction = {
    stage: { key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] } },
  } satisfies Prisma.LegalActionWhereInput;

  // Atualiza os eventos vindos do Google antes de contar (no máximo a cada
  // 5 min por escritório; nunca segura o Dashboard por mais de 4 s).
  await refreshGoogleShadowsIfStale(tenantId).catch(() => false);

  // Audiências a confirmar (texto das comunicações já gravadas; só leitura).
  const candidateScope = hearingCandidateScope(
    access.processes,
    access.hearings,
  );
  const noCandidates = { items: [], total: 0 };
  const candidatesPromise =
    candidateScope === null
      ? Promise.resolve(noCandidates)
      : listHearingCandidates(tenantId, {
          scopeWhere: candidateScope,
          clientGrant: access.clients,
          now,
          limit: 5,
        }).catch((error) => {
          // Lista auxiliar: uma falha aqui não derruba o Dashboard.
          console.error("[dashboard] audiências a confirmar:", error);
          return noCandidates;
        });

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
    agendamentosHoje,
    acoesHoje,
    protocolosPendentes,
    lembretesVencidos,
    mesClientes,
    mesAtendimentos,
    mesProcessos,
    mesAcoes,
    mesAcordos,
    agendaEvents,
    prazosDaAcao,
    prazosDaAcaoVencidos,
  ] = await Promise.all([
    count(W.client({ tenantId, isActive: true }), (where) =>
      prisma.client.count({ where }),
    ),
    count(W.process({ tenantId, status: "em_andamento" }), (where) =>
      prisma.process.count({ where }),
    ),
    count(
      W.deadline({
        process: { tenantId },
        completedAt: null,
        dueDate: { gte: periods.todayStart, lt: periods.next7Start },
      }),
      (where) => prisma.deadline.count({ where }),
    ),
    count(
      W.deadline({
        process: { tenantId },
        completedAt: null,
        dueDate: { lt: periods.todayStart },
      }),
      (where) => prisma.deadline.count({ where }),
    ),
    count(
      W.hearing({
        process: { tenantId },
        status: "agendada",
        date: { gte: periods.todayStart, lt: periods.next30Start },
      }),
      (where) => prisma.hearing.count({ where }),
    ),
    count(W.lead({ tenantId, temperature: "hot", isBot: false }), (where) =>
      prisma.lead.count({ where }),
    ),
    count(W.booking({ tenantId, status: "NOVO" }), (where) =>
      prisma.booking.count({ where }),
    ),
    W.financeVisible
      ? computeDashboardFinance(periods, tenantId)
      : Promise.resolve(EMPTY_FINANCE),
    list(
      W.deadline({
        process: { tenantId },
        completedAt: null,
        dueDate: { gte: periods.todayStart },
      }),
      (where) =>
        prisma.deadline.findMany({
          where,
          orderBy: { dueDate: "asc" },
          take: 6,
          include: { process: processSelect },
        }),
    ),
    list(
      W.hearing({
        process: { tenantId },
        status: "agendada",
        date: { gte: periods.todayStart },
      }),
      (where) =>
        prisma.hearing.findMany({
          where,
          orderBy: { date: "asc" },
          take: 5,
          include: { process: processSelect },
        }),
    ),
    list(W.booking({ tenantId, status: "NOVO" }), (where) =>
      prisma.booking.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ),
    list(W.lead({ tenantId, temperature: "hot", isBot: false }), (where) =>
      prisma.lead.findMany({
        where,
        orderBy: { lastSeenAt: "desc" },
        take: 5,
      }),
    ),
    count(
      W.deadline({
        process: { tenantId },
        completedAt: null,
        dueDate: todayRange,
      }),
      (where) => prisma.deadline.count({ where }),
    ),
    count(
      W.hearing({
        process: { tenantId },
        status: "agendada",
        date: todayRange,
      }),
      (where) => prisma.hearing.count({ where }),
    ),
    count(W.attendance({ tenantId, createdAt: todayRange }), (where) =>
      prisma.attendance.count({ where }),
    ),
    count(
      W.booking({
        tenantId,
        preferredDate: periods.todayKey,
        status: { in: ["NOVO", "CONFIRMADO"] },
      }),
      (where) => prisma.booking.count({ where }),
    ),
    count(
      W.action({ ...activeAction, tenantId, dueDate: todayRange }),
      (where) => prisma.legalAction.count({ where }),
    ),
    count(W.process({ tenantId, status: "pre_protocolo" }), (where) =>
      prisma.process.count({ where }),
    ),
    // Mesma definição de "vencido" de src/lib/reminders/repository.ts
    // (buildWhere com `overdue`): não resolvido e dueAt/snoozedUntil <= agora.
    count(
      W.reminder({
        tenantId,
        status: { in: ["PENDING", "SNOOZED"] },
        OR: [
          { status: "PENDING", dueAt: { lte: now } },
          { status: "SNOOZED", snoozedUntil: { lte: now } },
        ],
      }),
      (where) => prisma.entityReminder.count({ where }),
    ),
    count(W.client({ tenantId, createdAt: monthRange }), (where) =>
      prisma.client.count({ where }),
    ),
    count(W.attendance({ tenantId, createdAt: monthRange }), (where) =>
      prisma.attendance.count({ where }),
    ),
    count(W.process({ tenantId, createdAt: monthRange }), (where) =>
      prisma.process.count({ where }),
    ),
    count(W.action({ tenantId, createdAt: monthRange }), (where) =>
      prisma.legalAction.count({ where }),
    ),
    count(W.agreement({ tenantId, createdAt: monthRange }), (where) =>
      prisma.agreement.count({ where }),
    ),
    // Eventos da Agenda do escritório (Reunião/Perícia/Outro criados aqui +
    // os vindos do Google) dos próximos 30 dias.
    list(
      W.agenda({
        tenantId,
        status: { notIn: ["CONCLUIDO", "CANCELADO"] },
        start: { gte: periods.todayStart, lt: periods.next30Start },
      }),
      (where) =>
        prisma.agendaEvent.findMany({
          where,
          select: { category: true, start: true },
        }),
    ),
    // Prazos gravados na ação (espelho na Agenda), para a lista bater com o
    // calendário. A5.1B: também com o escopo da AÇÃO e do processo.
    list(
      agendaWithAction(
        W.agenda({
          tenantId,
          legalActionId: { not: null },
          category: "PRAZO",
          status: { notIn: ["CONCLUIDO", "CANCELADO"] },
          start: { gte: periods.todayStart },
        }),
      ),
      (where) =>
        prisma.agendaEvent.findMany({
          where,
          orderBy: { start: "asc" },
          take: 6,
          select: {
            id: true,
            title: true,
            start: true,
            legalActionId: true,
            processId: true,
            client: { select: { name: true } },
            process: {
              select: {
                processNumber: true,
                client: { select: { name: true } },
              },
            },
          },
        }),
    ),
    // BUG-013: só o espelho do prazo da ação. Prazo manual e do Google
    // ficavam somados aqui (e o do Google pode repetir um prazo de processo).
    count(
      agendaWithAction(
        W.agenda({
          tenantId,
          legalActionId: { not: null },
          category: "PRAZO",
          status: { notIn: ["CONCLUIDO", "CANCELADO"] },
          start: { lt: periods.todayStart },
        }),
      ),
      (where) => prisma.agendaEvent.count({ where }),
    ),
  ]);
  const agenda = countAgendaEvents(agendaEvents, periods);
  // Nome do cliente só com `clients:VIEW` no escopo da pessoa (uma consulta).
  const visibleClients = await visibleClientIds(
    tenantId,
    [...prazos, ...audiencias].flatMap((row) =>
      row.process.client ? [row.process.client.id] : [],
    ),
    access.clients,
  );
  const clientOf = (client: { id: number; name: string } | null) => ({
    clientName:
      clientAccessOf(client?.id, visibleClients) === "ok"
        ? (client?.name ?? null)
        : null,
    clientAccess: clientAccessOf(client?.id, visibleClients),
  });

  return {
    meta: {
      generatedAt: now.toISOString(),
      timeZone: DASHBOARD_TIME_ZONE,
      periods: {
        today: periods.todayKey,
        monthStart: periods.monthStartKey,
        monthEnd: periods.monthEndKey,
        next7End: periods.next7EndKey,
        next30End: periods.next30EndKey,
      },
    },
    kpis: {
      clientesAtivos,
      processosAtivos,
      prazos7dias: prazos7dias + agenda.prazos7dias,
      prazosVencidos: prazosVencidos + prazosDaAcaoVencidos,
      audienciasProximas: audienciasProximas + agenda.audiencias30dias,
      leadsQuentes,
      agendamentosNovos,
    },
    finance,
    financeVisible: W.financeVisible,
    proximosPrazos: [
      ...prazos.map((deadline) => ({
        id: deadline.id,
        title: deadline.title,
        dueDate: deadline.dueDate.toISOString(),
        status: computeDeadlineStatus(
          deadline.dueDate,
          deadline.completedAt,
          now,
        ),
        processId: deadline.processId,
        processNumber: deadline.process.processNumber,
        ...clientOf(deadline.process.client),
        actionId: null,
        href: `/painel/processos/${deadline.processId}`,
      })),
      ...prazosDaAcao.map((event) => ({
        id: event.id,
        title: event.title,
        dueDate: event.start.toISOString(),
        status: computeDeadlineStatus(event.start, null, now),
        processId: event.processId,
        processNumber: event.process?.processNumber ?? null,
        clientName: event.client?.name ?? event.process?.client?.name ?? null,
        clientAccess: "ok" as const,
        actionId: event.legalActionId,
        href: event.processId
          ? `/painel/processos/${event.processId}`
          : `/painel/acoes/${event.legalActionId}`,
      })),
    ]
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 6),
    proximasAudiencias: audiencias.map((hearing) => ({
      id: hearing.id,
      date: hearing.date.toISOString(),
      type: hearing.type,
      processId: hearing.processId,
      processNumber: hearing.process.processNumber,
      ...clientOf(hearing.process.client),
    })),
    audienciasAConfirmar: await candidatesPromise,
    agendamentosRecentes: bookings.map((booking) => ({
      id: booking.id,
      clientName: booking.clientName,
      area: booking.area,
      preferredDate: booking.preferredDate,
      preferredTime: booking.preferredTime,
      createdAt: booking.createdAt.toISOString(),
    })),
    leadsQuentes: leads.map((lead) => ({
      id: lead.id,
      name: lead.name,
      temperature: lead.temperature,
      score: lead.score,
      area: lead.declaredArea ?? lead.inferredArea ?? null,
      lastSeenAt: lead.lastSeenAt.toISOString(),
    })),
    foco: {
      prazos: prazosHoje + agenda.prazosHoje,
      audiencias: audienciasHoje + agenda.audienciasHoje,
      atendimentos: atendimentosHoje,
      agendamentos: agendamentosHoje + agenda.agendamentosHoje,
      compromissos: agenda.compromissosHoje,
      acoes: acoesHoje,
      protocolosPendentes,
      lembretesVencidos,
    },
    mes: {
      novosClientes: mesClientes,
      atendimentos: mesAtendimentos,
      recebido: finance.recebido,
      processos: mesProcessos,
      acoes: mesAcoes,
      acordos: mesAcordos,
    },
  };
}
