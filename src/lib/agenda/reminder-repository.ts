/**
 * CRUD dos lembretes (Reminder) de um item da Agenda + varredura do cron.
 * Destinatários (responsável + participantes) são resolvidos no envio, nunca
 * guardados no lembrete — assim uma troca de responsável já vale para
 * lembretes futuros sem precisar recriá-los.
 */

import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { activeMemberOf } from "@/lib/tenant/assert-in-tenant";
import { getMailer, escapeHtml } from "@/lib/email/mailer";
import { agendaWhenLabel, reminderOffsetLabel } from "./labels";
import {
  computeScheduledFor,
  shouldSendReminder,
  TERMINAL_STATUSES,
} from "./reminder-logic";

export type ReminderParentType =
  | "deadline"
  | "hearing"
  | "booking"
  | "agendaEvent";

function parentWhere(type: ReminderParentType, id: number) {
  switch (type) {
    case "deadline":
      return { deadlineId: id };
    case "hearing":
      return { hearingId: id };
    case "booking":
      return { bookingId: id };
    case "agendaEvent":
      return { agendaEventId: id };
  }
}

/**
 * Recalcula os lembretes de um item a partir da lista de offsets escolhida no
 * formulário: remove os que saíram da seleção, cria os novos, reagenda os que
 * continuam (só se ainda não foram enviados — um lembrete já disparado não
 * "volta" sozinho por causa de uma edição).
 */
export async function syncReminders(
  parentType: ReminderParentType,
  parentId: number,
  start: Date,
  offsetMinutes: number[],
): Promise<void> {
  const where = parentWhere(parentType, parentId);
  const existing = await prisma.reminder.findMany({ where });
  const desired = new Set(offsetMinutes);

  const toRemove = existing.filter((r) => !desired.has(r.offsetMinutes));
  if (toRemove.length) {
    await prisma.reminder.deleteMany({
      where: { id: { in: toRemove.map((r) => r.id) } },
    });
  }

  // `desired` (Set), não `offsetMinutes`: [60, 60] criava duas linhas e a 2ª
  // quebrava no @@unique([parent, offsetMinutes]) (P2002) com o evento já
  // criado e publicado no Google — a nova tentativa duplicava tudo.
  for (const minutes of desired) {
    const scheduledFor = computeScheduledFor(start, minutes);
    const current = existing.find((r) => r.offsetMinutes === minutes);
    if (current) {
      // SENT já saiu; SENDING está sendo enviado agora — nenhum dos dois
      // volta a PENDING por causa de uma edição.
      if (current.status !== "SENT" && current.status !== "SENDING") {
        await prisma.reminder.update({
          where: { id: current.id },
          data: { scheduledFor, status: "PENDING", error: null },
        });
      }
    } else {
      await prisma.reminder.create({
        data: { ...where, offsetMinutes: minutes, scheduledFor },
      });
    }
  }
}

/** Cancela os lembretes pendentes de um item (exclusão/cancelamento).
 * BUG-004: dentro de uma transação, passe o `db` dela — senão o
 * cancelamento é gravado fora e sobrevive a um rollback do chamador. */
export async function cancelReminders(
  parentType: ReminderParentType,
  parentId: number,
  db: DbClient = prisma,
): Promise<void> {
  await db.reminder.updateMany({
    where: { ...parentWhere(parentType, parentId), status: "PENDING" },
    data: { status: "CANCELED" },
  });
}

interface ResolvedReminder {
  title: string;
  whenLabel: string;
  startAt: Date;
  status: string;
  terminalStatuses: readonly string[];
  recipients: { email: string; name: string }[];
  processNumber?: string | null;
}

const processSel = {
  select: { processNumber: true },
};

async function resolveReminder(
  r: Awaited<ReturnType<typeof loadDueReminders>>[number],
  tenantId: string,
): Promise<ResolvedReminder | null> {
  if (r.deadlineId) {
    // Defesa em profundidade (Fase 1.2D): `r` já vem só de reminders
    // filtrados por tenant em `loadDueReminders`, mas o `where` explícito
    // aqui garante que um refactor futuro no filtro acima não abra uma
    // brecha silenciosa.
    const d = await prisma.deadline.findFirst({
      where: { id: r.deadlineId, process: { tenantId } },
      include: {
        process: processSel,
        responsible: { select: { email: true, name: true } },
      },
    });
    if (!d) return null;
    return {
      title: `Prazo: ${d.title}`,
      whenLabel: d.dueDate.toLocaleDateString("pt-BR"),
      startAt: d.dueDate,
      status: d.completedAt ? "CONCLUIDO" : "PENDENTE",
      terminalStatuses: TERMINAL_STATUSES.deadline,
      recipients: d.responsible ? [d.responsible] : [],
      processNumber: d.process.processNumber,
    };
  }
  if (r.hearingId) {
    const h = await prisma.hearing.findFirst({
      where: { id: r.hearingId, process: { tenantId } },
      include: {
        process: processSel,
        responsible: { select: { email: true, name: true } },
      },
    });
    if (!h) return null;
    return {
      title: `Audiência: ${h.type}`,
      whenLabel: agendaWhenLabel(h.date, false),
      startAt: h.date,
      status: h.status,
      terminalStatuses: TERMINAL_STATUSES.hearing,
      recipients: h.responsible ? [h.responsible] : [],
      processNumber: h.process.processNumber,
    };
  }
  if (r.bookingId) {
    const b = await prisma.booking.findFirst({
      where: { id: r.bookingId, tenantId },
    });
    if (!b) return null;
    const start = new Date(`${b.preferredDate}T${b.preferredTime}:00-03:00`);
    return {
      title: `Agendamento: ${b.clientName}`,
      whenLabel: `${b.preferredDate} às ${b.preferredTime}`,
      startAt: start,
      status: b.status,
      terminalStatuses: TERMINAL_STATUSES.booking,
      recipients: b.lawyerEmail
        ? [{ email: b.lawyerEmail, name: b.lawyerName }]
        : [],
    };
  }
  if (r.agendaEventId) {
    // SEC-003: só membros ativos do escritório do evento recebem lembrete,
    // mesmo que um vínculo antigo aponte para usuário de outro escritório.
    const e = await prisma.agendaEvent.findFirst({
      where: { id: r.agendaEventId, tenantId },
      include: {
        responsible: {
          select: {
            email: true,
            name: true,
            tenantMemberships: {
              where: { tenantId, active: true },
              select: { userId: true },
              take: 1,
            },
          },
        },
        participants: {
          where: activeMemberOf(tenantId),
          select: { email: true, name: true },
        },
      },
    });
    if (!e) return null;
    const responsible =
      e.responsible && e.responsible.tenantMemberships.length > 0
        ? { email: e.responsible.email, name: e.responsible.name }
        : null;
    const recipients = [
      ...(responsible ? [responsible] : []),
      ...e.participants,
    ];
    return {
      title: e.title,
      whenLabel: agendaWhenLabel(e.start, e.allDay),
      startAt: e.start,
      status: e.status,
      terminalStatuses: TERMINAL_STATUSES.agendaEvent,
      recipients,
    };
  }
  return null;
}

async function sendReminderEmail(
  info: ResolvedReminder,
  offsetMinutes: number,
): Promise<boolean> {
  const mailer = getMailer();
  if (!mailer) return false;
  const to = Array.from(
    new Set(info.recipients.map((r) => r.email.trim().toLowerCase())),
  );
  if (to.length === 0) return false;

  const label = reminderOffsetLabel(offsetMinutes);
  try {
    await mailer.transporter.sendMail({
      from: mailer.from,
      to,
      subject: `⏰ Lembrete (${label}): ${info.title}`,
      html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;color:#333">
        <div style="max-width:600px;margin:0 auto;padding:20px">
          <div style="background:#14345A;color:#fff;padding:16px 20px"><h2 style="margin:0">⏰ Lembrete</h2></div>
          <div style="background:#f9f9f9;padding:20px;margin-top:16px">
            <p><strong>${escapeHtml(info.title)}</strong></p>
            <p>Quando: ${escapeHtml(info.whenLabel)}</p>
            ${info.processNumber ? `<p>Processo: ${escapeHtml(info.processNumber)}</p>` : ""}
            <p style="margin-top:16px;font-size:13px;color:#666">${escapeHtml(label)}.</p>
          </div>
        </div></body></html>`,
      text: `Lembrete (${label}): ${info.title}\nQuando: ${info.whenLabel}${info.processNumber ? `\nProcesso: ${info.processNumber}` : ""}`,
    });
    return true;
  } catch {
    return false;
  }
}

const MAX_PER_RUN = 200;
const MAX_ATTEMPTS = 3;

/** Fase 1.2D (MT-3.5/3.11) — `Reminder` não tem `tenantId` próprio (é
 * polimórfico: exatamente uma das 4 FKs opcionais está preenchida). Filtra
 * via OR nas 4 relações — quando uma FK é null, o filtro relacional dela
 * nunca casa, então só sobra o braço do OR correspondente ao parent real. */
function loadDueReminders(tenantId: string, staleSendingBefore: Date) {
  return prisma.reminder.findMany({
    where: {
      scheduledFor: { lte: new Date() },
      AND: [
        // PENDING, ou SENDING parado (o processo que o reivindicou caiu antes
        // de concluir): volta a ser elegível depois de STALE_SENDING_MS.
        {
          OR: [
            { status: "PENDING" },
            { status: "SENDING", updatedAt: { lt: staleSendingBefore } },
          ],
        },
        {
          OR: [
            { deadline: { process: { tenantId } } },
            { hearing: { process: { tenantId } } },
            { booking: { tenantId } },
            { agendaEvent: { tenantId } },
          ],
        },
      ],
    },
    orderBy: { scheduledFor: "asc" },
    take: MAX_PER_RUN,
  });
}

/** Tempo até um lembrete SENDING parado ser considerado órfão. */
const STALE_SENDING_MS = 15 * 60 * 1000;

/** Feature-031.5 — reivindica o lembrete antes de enviar (PENDING → SENDING,
 * atômico). Duas execuções do cron sobrepostas carregavam os mesmos
 * PENDING e os dois e-mails saíam; só quem reivindica (count 1) envia. */
async function claimReminder(
  id: number,
  staleSendingBefore: Date,
): Promise<boolean> {
  const { count } = await prisma.reminder.updateMany({
    where: {
      id,
      OR: [
        { status: "PENDING" },
        { status: "SENDING", updatedAt: { lt: staleSendingBefore } },
      ],
    },
    data: { status: "SENDING" },
  });
  return count === 1;
}

/** Varre lembretes vencidos e dispara e-mail. Idempotente mesmo com duas
 * execuções ao mesmo tempo: cada lembrete é reivindicado (PENDING → SENDING)
 * antes do envio e só depois vira SENT, FAILED ou volta a PENDING.
 *
 * PROIBIDO chamar sem tenantId (varreria todos os tenants juntos) — o cron
 * (`/api/cron/agenda-reminders`) itera os tenants ativos e chama esta função
 * uma vez por tenant, nunca uma varredura global. */
export async function sweepDueReminders(tenantId: string): Promise<{
  sent: number;
  failed: number;
  skipped: number;
}> {
  const now = new Date();
  const staleSendingBefore = new Date(now.getTime() - STALE_SENDING_MS);
  const due = await loadDueReminders(tenantId, staleSendingBefore);
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const r of due) {
    // Outro processo já pegou este lembrete: não envia, não conta.
    if (!(await claimReminder(r.id, staleSendingBefore))) continue;

    const info = await resolveReminder(r, tenantId);
    if (
      !info ||
      !shouldSendReminder(
        {
          status: info.status,
          startAt: info.startAt,
          terminalStatuses: info.terminalStatuses,
        },
        now,
      )
    ) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: { status: "CANCELED" },
      });
      skipped++;
      continue;
    }

    if (info.recipients.length === 0) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: { status: "CANCELED", error: "Sem destinatário com e-mail." },
      });
      skipped++;
      continue;
    }

    const ok = await sendReminderEmail(info, r.offsetMinutes);
    if (ok) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          attempts: { increment: 1 },
        },
      });
      sent++;
    } else {
      const attempts = r.attempts + 1;
      await prisma.reminder.update({
        where: { id: r.id },
        data: {
          attempts,
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          error:
            "Falha ao enviar e-mail (SMTP não configurado ou indisponível).",
        },
      });
      failed++;
    }
  }

  return { sent, failed, skipped };
}
