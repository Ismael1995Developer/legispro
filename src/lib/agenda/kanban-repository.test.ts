import { beforeEach, describe, expect, it, vi } from "vitest";

const deadline = vi.hoisted(() => ({ findMany: vi.fn() }));
const hearing = vi.hoisted(() => ({ findMany: vi.fn() }));
const booking = vi.hoisted(() => ({ findMany: vi.fn() }));
const agendaEvent = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { deadline, hearing, booking, agendaEvent },
}));
vi.mock("./google-sync", () => ({
  pushAndNotifyBooking: vi.fn(),
  reconcileBooking: vi.fn(),
  reconcileDeadline: vi.fn(),
  reconcileHearing: vi.fn(),
}));
vi.mock("./agenda-event-repository", () => ({
  updateAgendaEventStatus: vi.fn(),
}));

import {
  getKanbanItems,
  KANBAN_TERMINAL_WINDOW_DAYS,
} from "./kanban-repository";

const NOW = new Date("2026-11-13T15:00:00.000Z");

describe("getKanbanItems — janela de concluídos (Feature-031.5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const m of [deadline, hearing, booking, agendaEvent]) {
      m.findMany.mockResolvedValue([]);
    }
  });

  it("traz os MAIS RECENTES (desc) e tudo o que está em aberto, em qualquer data", async () => {
    await getKanbanItems("t1", NOW);

    const since = new Date(
      NOW.getTime() - KANBAN_TERMINAL_WINDOW_DAYS * 86_400_000,
    );

    const d = deadline.findMany.mock.calls[0][0];
    expect(d.orderBy).toEqual({ dueDate: "desc" });
    expect(d.where).toMatchObject({
      process: { tenantId: "t1" },
      OR: [{ completedAt: null }, { completedAt: { gte: since } }],
    });

    const h = hearing.findMany.mock.calls[0][0];
    expect(h.orderBy).toEqual({ date: "desc" });
    expect(h.where.OR).toEqual([
      { status: "agendada" },
      { date: { gte: since } },
    ]);

    const e = agendaEvent.findMany.mock.calls[0][0];
    expect(e.orderBy).toEqual({ start: "desc" });
    expect(e.where.OR[0]).toEqual({
      status: { notIn: ["CONCLUIDO", "CANCELADO"] },
    });

    expect(booking.findMany.mock.calls[0][0].where.tenantId).toBe("t1");
  });

  it("com 300+ concluídos antigos, o prazo novo aparece (o corte é pelos mais recentes)", async () => {
    const base = {
      process: { processNumber: null, client: null },
      responsible: null,
      responsibleId: null,
      priority: "MEDIA",
    };
    // O banco devolve em ordem desc: o novo primeiro.
    deadline.findMany.mockResolvedValue([
      {
        ...base,
        id: 999,
        title: "Prazo novo",
        dueDate: new Date("2026-11-20T15:00:00.000Z"),
        completedAt: null,
        processId: 1,
      },
      {
        ...base,
        id: 1,
        title: "Prazo velho",
        dueDate: new Date("2026-10-01T15:00:00.000Z"),
        completedAt: new Date("2026-10-02T15:00:00.000Z"),
        processId: 1,
      },
    ]);

    const items = await getKanbanItems("t1", NOW);

    // Entrega cronológica por fonte (o mais antigo primeiro), como antes.
    expect(items.map((i) => i.id)).toEqual([1, 999]);
    expect(items.find((i) => i.id === 999)?.kanbanStatus).toBe("A_FAZER");
  });
});
