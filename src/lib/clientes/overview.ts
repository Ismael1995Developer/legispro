import { prisma } from "@/lib/prisma";
import { computeSummary } from "@/lib/financeiro/finance-repository";
import {
  daysBetween,
  startOfSaoPauloDate,
  startOfToday,
} from "@/lib/dashboard/date";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";

export interface ClientOverview {
  activeProcesses: number;
  feesReceived: number;
  feesPending: number;
  lastContact: string;
  pendingDocuments: number;
  nextCommitment: string;
}

const CLOSED_PROCESS = ["arquivado", "finalizado"];
const DOCUMENT_STAGE_KEYS = ["DOCUMENTOS_PENDENTES", "DOCUMENTOS"];

export function lastContactLabel(at: Date | null, now = new Date()): string {
  if (!at) return "Sem registro";
  const days = daysBetween(
    startOfSaoPauloDate(saoPauloDateKey(at)),
    startOfSaoPauloDate(saoPauloDateKey(now)),
  );
  if (days <= 0) return "Hoje";
  if (days === 1) return "Há 1 dia";
  return `Há ${days} dias`;
}

export function nextCommitmentLabel(at: Date | null): string {
  if (!at) return "Nenhum";
  return formatDateBR(saoPauloDateKey(at));
}

function latest(dates: Array<Date | null | undefined>): Date | null {
  let best: Date | null = null;
  for (const date of dates) {
    if (!date) continue;
    if (!best || date > best) best = date;
  }
  return best;
}

function earliest(dates: Array<Date | null | undefined>): Date | null {
  let best: Date | null = null;
  for (const date of dates) {
    if (!date) continue;
    if (!best || date < best) best = date;
  }
  return best;
}

/** Indicadores da ficha: processos em aberto, honorários do cliente,
 * último contato, ações paradas em documentos e o próximo compromisso. */
export async function getClientOverview(
  clientId: number,
  tenantId: string,
  now = new Date(),
): Promise<ClientOverview> {
  const today = startOfToday(now);
  const processOfClient = { tenantId, clientId };
  const [
    activeProcesses,
    fees,
    pendingDocuments,
    lastAttendance,
    lastEvent,
    lastHearing,
    nextEvent,
    nextHearing,
  ] = await Promise.all([
    prisma.process.count({
      where: { ...processOfClient, status: { notIn: CLOSED_PROCESS } },
    }),
    computeSummary(tenantId, clientId, undefined, undefined, now),
    prisma.legalAction.count({
      where: {
        tenantId,
        clientId,
        stage: { key: { in: DOCUMENT_STAGE_KEYS }, isClosing: false },
      },
    }),
    prisma.attendance.aggregate({
      where: { tenantId, clientId },
      _max: { createdAt: true },
    }),
    prisma.agendaEvent.aggregate({
      where: {
        tenantId,
        clientId,
        status: { not: "CANCELADO" },
        start: { lt: now },
      },
      _max: { start: true },
    }),
    prisma.hearing.aggregate({
      where: {
        status: { not: "cancelada" },
        date: { lt: now },
        process: processOfClient,
      },
      _max: { date: true },
    }),
    prisma.agendaEvent.aggregate({
      where: {
        tenantId,
        clientId,
        status: { notIn: ["CONCLUIDO", "CANCELADO"] },
        start: { gte: today },
      },
      _min: { start: true },
    }),
    prisma.hearing.aggregate({
      where: {
        status: "agendada",
        date: { gte: today },
        process: processOfClient,
      },
      _min: { date: true },
    }),
  ]);

  return {
    activeProcesses,
    feesReceived: fees.recebido,
    feesPending: fees.aReceber,
    lastContact: lastContactLabel(
      latest([
        lastAttendance._max.createdAt,
        lastEvent._max.start,
        lastHearing._max.date,
      ]),
      now,
    ),
    pendingDocuments,
    nextCommitment: nextCommitmentLabel(
      earliest([nextEvent._min.start, nextHearing._min.date]),
    ),
  };
}
