import { describe, it, expect } from "vitest";
import { createAttendanceSchema } from "./validation";
import { getChecklist } from "@/data/atendimento-checklists";

describe("createAttendanceSchema", () => {
  it("aceita um atendimento válido e coage clientId", () => {
    const r = createAttendanceSchema.safeParse({
      clientId: "5",
      area: "trabalhista",
      summary: "Cliente busca verbas rescisórias.",
      answers: { vinculo: "CLT", ultimo_salario: 2500, tem_ctps: true },
      estimatedValue: "1500,00",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.clientId).toBe(5);
      expect(r.data.estimatedValue).toBe(1500);
      expect(r.data.answers?.vinculo).toBe("CLT");
    }
  });

  it("rejeita sem cliente", () => {
    const r = createAttendanceSchema.safeParse({ area: "familia" });
    expect(r.success).toBe(false);
  });

  it("rejeita área inválida", () => {
    const r = createAttendanceSchema.safeParse({
      clientId: 1,
      area: "inexistente",
    });
    expect(r.success).toBe(false);
  });
});

describe("getChecklist", () => {
  it("retorna o checklist específico da área", () => {
    const tr = getChecklist("trabalhista");
    expect(tr.some((q) => q.id === "vinculo")).toBe(true);
  });

  it("usa o checklist padrão para áreas sem conjunto próprio", () => {
    const out = getChecklist("empresarial");
    expect(out.length).toBeGreaterThan(0);
    expect(out.some((q) => q.id === "resumo_caso")).toBe(true);
  });
});
