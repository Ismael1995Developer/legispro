import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
// Nunca toca SMTP real: o mailer é simulado por inteiro.
vi.mock("@/lib/email/mailer", () => ({
  getMailer: () => ({ transporter: { sendMail }, from: "teste@legispro" }),
  escapeHtml: (s: string) => s,
}));

type Row = { id: number; status: string; updatedAt: Date };

const state = vi.hoisted(() => ({ rows: [] as Row[] }));

const reminder = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
}));
const agendaEvent = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { reminder, agendaEvent } }));

import { sweepDueReminders } from "./reminder-repository";

const futureEvent = () => ({
  title: "Reunião",
  allDay: false,
  start: new Date(Date.now() + 3 * 3_600_000),
  status: "AGENDADO",
  responsible: { email: "adv@x.com", name: "Adv" },
  participants: [],
});

describe("sweepDueReminders — envio idempotente (Feature-031.5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.rows = [
      { id: 1, status: "PENDING", updatedAt: new Date(Date.now() - 60_000) },
    ];
    // Duas execuções sobrepostas carregam o MESMO lembrete PENDING.
    reminder.findMany.mockImplementation(async () => [
      { id: 1, agendaEventId: 9, offsetMinutes: 60, attempts: 0 },
    ]);
    // updateMany condicional e atômico, como o Postgres: só um vence.
    reminder.updateMany.mockImplementation(
      async ({ where, data }: { where: { id: number }; data: object }) => {
        const row = state.rows.find((r) => r.id === where.id);
        if (!row || row.status !== "PENDING") return { count: 0 };
        Object.assign(row, data, { updatedAt: new Date() });
        return { count: 1 };
      },
    );
    reminder.update.mockImplementation(
      async ({ where, data }: { where: { id: number }; data: object }) => {
        const row = state.rows.find((r) => r.id === where.id);
        if (row) Object.assign(row, data);
        return row;
      },
    );
    agendaEvent.findFirst.mockImplementation(async () => futureEvent());
  });

  it("duas execuções ao mesmo tempo enviam UM e-mail", async () => {
    const [a, b] = await Promise.all([
      sweepDueReminders("t1"),
      sweepDueReminders("t1"),
    ]);

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(a.sent + b.sent).toBe(1);
    expect(state.rows[0].status).toBe("SENT");
  });

  it("reivindica (PENDING → SENDING) ANTES de enviar", async () => {
    sendMail.mockImplementationOnce(async () => {
      expect(state.rows[0].status).toBe("SENDING");
    });

    await sweepDueReminders("t1");

    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("falha no envio volta para PENDING (nova tentativa) em vez de ficar SENDING", async () => {
    sendMail.mockRejectedValueOnce(new Error("smtp fora"));

    const result = await sweepDueReminders("t1");

    expect(result.failed).toBe(1);
    expect(state.rows[0].status).toBe("PENDING");
  });
});
