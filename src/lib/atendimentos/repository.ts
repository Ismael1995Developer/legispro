/**
 * Repositório de atendimentos (Attendance) — PostgreSQL/Prisma. O atendimento
 * amarra a consulta: cliente, área, respostas do checklist e vínculos
 * (processo/honorários) já criados pelos respectivos módulos.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import type { Attendance, Prisma, PrismaClient } from "@prisma/client";
import type {
  AttendanceAnswers,
  AttendanceDTO,
  AttendanceListFilters,
  AttendanceListResult,
} from "./types";
import type { AttendanceCreateInput } from "./validation";

const PAGE_SIZE = 20;

const relInclude = {
  client: { select: { name: true } },
  process: { select: { processNumber: true } },
} satisfies Prisma.AttendanceInclude;

type AttendanceWithRels = Attendance & {
  client?: { name: string } | null;
  process?: { processNumber: string | null } | null;
};

function toAttendanceDTO(a: AttendanceWithRels): AttendanceDTO {
  return {
    id: a.id,
    clientId: a.clientId,
    clientName: a.client?.name ?? null,
    area: a.area,
    status: a.status,
    summary: a.summary,
    answers: (a.answers as AttendanceAnswers | null) ?? null,
    estimatedValue: a.estimatedValue,
    notes: a.notes,
    processId: a.processId,
    processNumber: a.process?.processNumber ?? null,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export async function listAttendances(
  filters: AttendanceListFilters,
): Promise<AttendanceListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.AttendanceWhereInput = {};
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.area) where.area = filters.area;
  if (filters.from || filters.to) {
    where.createdAt = saoPauloDateRange(filters.from, filters.to);
  }

  const [total, rows] = await Promise.all([
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: relInclude,
    }),
  ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    attendances: rows.map(toAttendanceDTO),
  };
}

export async function getAttendance(id: number): Promise<AttendanceDTO | null> {
  const a = await prisma.attendance.findUnique({
    where: { id },
    include: relInclude,
  });
  return a ? toAttendanceDTO(a) : null;
}

/** `db` opcional (BUG-013) — permite compor esta criação dentro da mesma
 * transação do orquestrador de atendimento (wizard.ts). */
export async function createAttendance(
  input: AttendanceCreateInput,
  userId?: number,
  db: PrismaClient | Prisma.TransactionClient = prisma,
): Promise<AttendanceDTO> {
  const a = await db.attendance.create({
    data: {
      clientId: input.clientId,
      area: input.area,
      summary: input.summary ?? null,
      answers: (input.answers ?? undefined) as
        | Prisma.InputJsonValue
        | undefined,
      estimatedValue: input.estimatedValue ?? null,
      notes: input.notes ?? null,
      processId: input.processId ?? null,
      createdById: userId ?? null,
    },
    include: relInclude,
  });
  return toAttendanceDTO(a);
}

/**
 * BUG-015: exclusão era um `delete` puro, sem nenhuma trilha — dado jurídico
 * apagado sem registrar quem/quando/o quê. Snapshot mínimo (nunca as
 * respostas do checklist, que podem conter dado sensível) + delete na
 * mesma transação, para nunca existir um "apagou mas não conseguiu
 * auditar" nem um "audit de algo que não foi apagado de verdade".
 */
export async function deleteAttendance(
  id: number,
  actorId?: number,
): Promise<void> {
  const existing = await prisma.attendance.findUnique({
    where: { id },
    select: { clientId: true, area: true, processId: true },
  });
  if (!existing) return;

  await prisma.$transaction(async (tx) => {
    if (actorId) {
      await recordAudit(
        {
          actorId,
          action: "DELETE",
          entityType: "Attendance",
          entityId: id,
          changes: existing,
        },
        tx,
      );
    }
    await tx.attendance.delete({ where: { id } });
  });
}
