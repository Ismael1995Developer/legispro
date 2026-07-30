import { describe, it, expect } from "vitest";
import {
  computeScheduledFor,
  shouldSendReminder,
  TERMINAL_STATUSES,
} from "./reminder-logic";

describe("computeScheduledFor", () => {
  it("subtrai os minutos do início", () => {
    const start = new Date("2026-08-10T14:00:00.000Z");
    expect(computeScheduledFor(start, 30).toISOString()).toBe(
      "2026-08-10T13:30:00.000Z",
    );
    expect(computeScheduledFor(start, 1440).toISOString()).toBe(
      "2026-08-09T14:00:00.000Z",
    );
  });
});

describe("shouldSendReminder", () => {
  const now = new Date("2026-08-10T10:00:00.000Z");

  it("envia quando o item está pendente e no futuro", () => {
    expect(
      shouldSendReminder(
        {
          status: "A_FAZER",
          startAt: new Date("2026-08-10T14:00:00.000Z"),
          terminalStatuses: TERMINAL_STATUSES.agendaEvent,
        },
        now,
      ),
    ).toBe(true);
  });

  it("não envia para item concluído", () => {
    expect(
      shouldSendReminder(
        {
          status: "CONCLUIDO",
          startAt: new Date("2026-08-10T14:00:00.000Z"),
          terminalStatuses: TERMINAL_STATUSES.agendaEvent,
        },
        now,
      ),
    ).toBe(false);
  });

  it("não envia para item cancelado", () => {
    expect(
      shouldSendReminder(
        {
          status: "CANCELADO",
          startAt: new Date("2026-08-10T14:00:00.000Z"),
          terminalStatuses: TERMINAL_STATUSES.agendaEvent,
        },
        now,
      ),
    ).toBe(false);
  });

  it("não envia para item cujo horário já passou", () => {
    expect(
      shouldSendReminder(
        {
          status: "A_FAZER",
          startAt: new Date("2026-08-09T08:00:00.000Z"),
          terminalStatuses: TERMINAL_STATUSES.agendaEvent,
        },
        now,
      ),
    ).toBe(false);
  });

  it("audiência adiada/realizada/cancelada não recebe lembrete", () => {
    for (const status of TERMINAL_STATUSES.hearing) {
      expect(
        shouldSendReminder(
          {
            status,
            startAt: new Date("2026-08-10T14:00:00.000Z"),
            terminalStatuses: TERMINAL_STATUSES.hearing,
          },
          now,
        ),
      ).toBe(false);
    }
  });
});
