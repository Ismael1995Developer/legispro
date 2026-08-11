import { describe, expect, it } from "vitest";
import {
  isReminderOverdue,
  needsShowingToday,
  startOfSaoPauloDay,
} from "./logic";

const NOW = new Date("2026-08-10T15:00:00-03:00");

describe("isReminderOverdue", () => {
  it("PENDING vence quando dueAt já passou", () => {
    expect(
      isReminderOverdue(
        "PENDING",
        new Date("2026-08-09T12:00:00-03:00"),
        null,
        NOW,
      ),
    ).toBe(true);
    expect(
      isReminderOverdue(
        "PENDING",
        new Date("2026-08-11T12:00:00-03:00"),
        null,
        NOW,
      ),
    ).toBe(false);
  });

  it("SNOOZED usa snoozedUntil, não o dueAt original", () => {
    const oldDueAt = new Date("2026-08-01T12:00:00-03:00"); // já passou
    expect(
      isReminderOverdue(
        "SNOOZED",
        oldDueAt,
        new Date("2026-08-20T12:00:00-03:00"), // adiado pro futuro
        NOW,
      ),
    ).toBe(false);
    expect(
      isReminderOverdue(
        "SNOOZED",
        oldDueAt,
        new Date("2026-08-05T12:00:00-03:00"), // adiado, mas já passou também
        NOW,
      ),
    ).toBe(true);
  });

  it("RESOLVED nunca está vencido, mesmo com dueAt no passado", () => {
    expect(
      isReminderOverdue(
        "RESOLVED",
        new Date("2026-01-01T12:00:00-03:00"),
        null,
        NOW,
      ),
    ).toBe(false);
  });
});

describe("needsShowingToday", () => {
  it("não vencido nunca precisa aparecer", () => {
    expect(
      needsShowingToday(
        "PENDING",
        new Date("2026-08-20T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe(false);
  });

  it("vencido e nunca mostrado precisa aparecer", () => {
    expect(
      needsShowingToday(
        "PENDING",
        new Date("2026-08-01T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe(true);
  });

  it("vencido e já mostrado HOJE não precisa reaparecer no popup", () => {
    expect(
      needsShowingToday(
        "PENDING",
        new Date("2026-08-01T12:00:00-03:00"),
        null,
        new Date("2026-08-10T09:00:00-03:00"), // mostrado hoje de manhã
        NOW,
      ),
    ).toBe(false);
  });

  it("vencido e mostrado ONTEM precisa reaparecer hoje (repetição diária)", () => {
    expect(
      needsShowingToday(
        "PENDING",
        new Date("2026-08-01T12:00:00-03:00"),
        null,
        new Date("2026-08-09T23:00:00-03:00"), // mostrado ontem à noite
        NOW,
      ),
    ).toBe(true);
  });

  it("'visto' nunca equivale a 'resolvido' — RESOLVED não aparece mesmo sem lastShownAt", () => {
    expect(
      needsShowingToday(
        "RESOLVED",
        new Date("2026-08-01T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe(false);
  });
});

describe("startOfSaoPauloDay", () => {
  it("normaliza para 00:00 no fuso de São Paulo", () => {
    expect(startOfSaoPauloDay(NOW).toISOString()).toBe(
      new Date("2026-08-10T00:00:00-03:00").toISOString(),
    );
  });
});
