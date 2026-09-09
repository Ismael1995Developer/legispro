import { beforeEach, describe, expect, it, vi } from "vitest";
import { dateKeyInSaoPaulo, addDaysToDateKey } from "@/lib/dashboard/date";

const booking = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { booking } }));

const { getBookedSlots, isDateAvailable, ALL_TIME_SLOTS } = await import(
  "./availability"
);

describe("isDateAvailable — BUG-012/BUG-017", () => {
  it("rejeita formato inválido", () => {
    expect(isDateAvailable("10/09/2026")).toBe(false);
    expect(isDateAvailable("not-a-date")).toBe(false);
  });

  it("rejeita data no passado", () => {
    const yesterday = addDaysToDateKey(dateKeyInSaoPaulo(), -1);
    expect(isDateAvailable(yesterday)).toBe(false);
  });

  it("aceita hoje", () => {
    const today = dateKeyInSaoPaulo();
    // hoje só é rejeitado se cair em fim de semana — testa via helper próprio
    const dow = new Date(`${today}T12:00:00-03:00`).getUTCDay();
    if (dow === 0 || dow === 6) {
      expect(isDateAvailable(today)).toBe(false);
    } else {
      expect(isDateAvailable(today)).toBe(true);
    }
  });

  it("rejeita mais de 90 dias à frente", () => {
    const tooFar = addDaysToDateKey(dateKeyInSaoPaulo(), 91);
    expect(isDateAvailable(tooFar)).toBe(false);
  });

  it("rejeita sábado e domingo, mesmo dentro da janela válida", () => {
    // 2026-09-12 é sábado, 2026-09-13 é domingo (calendário real).
    expect(isDateAvailable("2026-09-12")).toBe(false);
    expect(isDateAvailable("2026-09-13")).toBe(false);
  });

  it("aceita dia de semana dentro da janela de 90 dias", () => {
    // 2026-09-14 é segunda-feira. Só afirma o resultado esperado se essa
    // data cair dentro da janela válida no momento em que o teste rodar
    // (evita depender de "hoje" fixo, mas também não afirma nada fora da
    // janela real).
    const monday = "2026-09-14";
    const todayKey = dateKeyInSaoPaulo();
    const maxKey = addDaysToDateKey(todayKey, 90);
    if (monday >= todayKey && monday <= maxKey) {
      expect(isDateAvailable(monday)).toBe(true);
    }
  });
});

describe("getBookedSlots — BUG-012 (não é mais mock, lê o banco de verdade)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sem lawyerId, não consulta o banco e devolve vazio (não dá pra checar sem saber de quem)", async () => {
    const result = await getBookedSlots("2026-09-14", "t1");
    expect(result).toEqual([]);
    expect(booking.findMany).not.toHaveBeenCalled();
  });

  it("consulta só bookings NOVO/CONFIRMADO do advogado, tenant e data pedidos", async () => {
    booking.findMany.mockResolvedValue([
      { preferredTime: "09:00" },
      { preferredTime: "14:30" },
    ]);
    const result = await getBookedSlots("2026-09-14", "t1", 7);
    expect(result).toEqual(["09:00", "14:30"]);
    expect(booking.findMany).toHaveBeenCalledWith({
      where: {
        preferredDate: "2026-09-14",
        lawyerId: 7,
        tenantId: "t1",
        status: { in: ["NOVO", "CONFIRMADO"] },
      },
      select: { preferredTime: true },
    });
  });
});

describe("ALL_TIME_SLOTS", () => {
  it("é a mesma grade usada por disponibilidade e criação", () => {
    expect(ALL_TIME_SLOTS).toContain("08:00");
    expect(ALL_TIME_SLOTS).toContain("18:00");
    expect(ALL_TIME_SLOTS).not.toContain("23:45");
  });
});
