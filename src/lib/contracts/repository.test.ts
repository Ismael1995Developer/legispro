import { describe, expect, it } from "vitest";
import { parseBrazilDate } from "@/lib/acordos/status";
import { resolveReminderDueDate } from "./repository";
import type { SignContractInput } from "./validation";

function baseInput(
  overrides: Partial<SignContractInput> = {},
): SignContractInput {
  return {
    clientId: 1,
    area: "trabalhista",
    priority: "normal",
    signedAt: "2026-08-10",
    reminderDays: 7,
    ...overrides,
  };
}

describe("resolveReminderDueDate", () => {
  it("soma reminderDays corridos à data de assinatura", () => {
    const signedAt = parseBrazilDate("2026-08-10");
    const due = resolveReminderDueDate(
      baseInput({ reminderDays: 7, reminderDate: undefined }),
      signedAt,
    );
    expect(due.toISOString().slice(0, 10)).toBe("2026-08-17");
  });

  it("usa reminderDate diretamente quando informado, ignorando reminderDays", () => {
    const signedAt = parseBrazilDate("2026-08-10");
    const due = resolveReminderDueDate(
      baseInput({ reminderDays: undefined, reminderDate: "2026-09-01" }),
      signedAt,
    );
    expect(due.toISOString().slice(0, 10)).toBe("2026-09-01");
  });

  it("sem reminderDays informado, assume 7 dias (padrão)", () => {
    const signedAt = parseBrazilDate("2026-01-01");
    const due = resolveReminderDueDate(
      baseInput({ reminderDays: undefined, reminderDate: undefined }),
      signedAt,
    );
    expect(due.toISOString().slice(0, 10)).toBe("2026-01-08");
  });

  it("atravessa virada de mês corretamente", () => {
    const signedAt = parseBrazilDate("2026-08-28");
    const due = resolveReminderDueDate(
      baseInput({ reminderDays: 5, reminderDate: undefined }),
      signedAt,
    );
    expect(due.toISOString().slice(0, 10)).toBe("2026-09-02");
  });
});
