import { describe, expect, it } from "vitest";
import { createLegalActionSchema } from "./validation";

describe("createLegalActionSchema", () => {
  it("aceita ação vinculada a cliente com checklist", () => {
    const result = createLegalActionSchema.safeParse({
      title: "Reclamatória de horas extras",
      actionType: "Reclamatória trabalhista",
      clientId: "12",
      priority: "alta",
      dueDate: "2026-08-20",
      checklist: [{ title: "Separar contracheques", completed: false }],
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.clientId).toBe(12);
  });

  it("rejeita ação sem cliente", () => {
    expect(
      createLegalActionSchema.safeParse({
        title: "Preparar defesa",
        actionType: "Contestação",
      }).success,
    ).toBe(false);
  });
});
