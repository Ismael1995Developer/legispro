import { describe, it, expect } from "vitest";
import { createEntrySchema, updateEntrySchema } from "./validation";

describe("createEntrySchema", () => {
  it("aceita uma receita avulsa e normaliza o valor", () => {
    const r = createEntrySchema.safeParse({
      type: "receita",
      description: "Honorários iniciais",
      amount: "1500,50",
      dueDate: "2026-07-01",
      clientId: 1,
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.amount).toBe(1500.5);
  });

  it("rejeita valor não positivo", () => {
    const r = createEntrySchema.safeParse({
      type: "receita",
      description: "Honorários",
      amount: "0",
      dueDate: "2026-07-01",
    });
    expect(r.success).toBe(false);
  });

  it("rejeita lançamento sem vencimento", () => {
    const r = createEntrySchema.safeParse({
      type: "despesa",
      description: "Custas processuais",
      amount: "100",
    });
    expect(r.success).toBe(false);
  });

  it("rejeita tipo inválido", () => {
    const r = createEntrySchema.safeParse({
      type: "outro",
      description: "Teste",
      amount: "100",
      dueDate: "2026-07-01",
    });
    expect(r.success).toBe(false);
  });

  it("aceita plano parcelado e coage installmentCount/clientId", () => {
    const r = createEntrySchema.safeParse({
      type: "receita",
      description: "Contrato de honorários",
      amount: "10000",
      dueDate: "2026-07-01",
      installmentCount: "10",
      clientId: "3",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.installmentCount).toBe(10);
      expect(r.data.clientId).toBe(3);
    }
  });

  it("normaliza opcionais vazios para undefined", () => {
    const r = createEntrySchema.safeParse({
      type: "despesa",
      description: "Aluguel",
      amount: "2000",
      dueDate: "2026-07-05",
      clientId: 1,
      category: "",
      paymentMethod: "",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.category).toBeUndefined();
      expect(r.data.paymentMethod).toBeUndefined();
    }
  });
});

describe("updateEntrySchema", () => {
  it("aceita dar baixa com forma de pagamento", () => {
    const r = updateEntrySchema.safeParse({
      paid: true,
      paidAt: "2026-07-01",
      paidAmount: "1500,50",
      paymentMethod: "pix",
    });
    expect(r.success).toBe(true);
  });

  it("rejeita baixa sem data efetiva", () => {
    expect(updateEntrySchema.safeParse({ paid: true }).success).toBe(false);
  });

  it("rejeita forma de pagamento inválida", () => {
    const r = updateEntrySchema.safeParse({ paymentMethod: "bitcoin" });
    expect(r.success).toBe(false);
  });
});
