import { describe, expect, it } from "vitest";
import { createTaxProfileSchema } from "@/lib/tributario/validation";
import {
  assessmentShown,
  emptyProfileForm,
  formatRate,
  priorRevenueMonths,
  profilePayload,
} from "./impostos-client";

describe("profilePayload", () => {
  it("formulário padrão + percentual vira perfil válido de reserva", () => {
    const form = { ...emptyProfileForm("2027-01-01"), reservePercent: "6,5" };
    const parsed = createTaxProfileSchema.safeParse(profilePayload(form));
    expect(parsed.success && parsed.data.reservePercent).toBe(6.5);
  });

  it("descarta meses zerados da receita anterior e campos do art. 127 desmarcado", () => {
    const form = {
      ...emptyProfileForm("2027-01-01"),
      mode: "estimativa",
      art127ConfirmedAt: "2026-12-01",
      priorMonthlyRevenue: { "2026-01": 15000, "2026-02": 0 },
    };
    const payload = profilePayload(form);
    expect(payload.priorMonthlyRevenue).toEqual({ "2026-01": 15000 });
    expect(payload.art127ConfirmedAt).toBe("");
    expect(createTaxProfileSchema.safeParse(payload).success).toBe(true);
  });
});

describe("priorRevenueMonths", () => {
  it("12 meses antes do início do perfil", () => {
    const months = priorRevenueMonths("2027-01-01");
    expect(months[0]).toBe("2026-01");
    expect(months.at(-1)).toBe("2026-12");
    expect(priorRevenueMonths("")).toEqual([]);
  });
});

describe("assessmentShown", () => {
  it("apurado vence o estimado; nunca soma", () => {
    expect(
      assessmentShown({ assessedAmount: 470, estimatedAmount: 450 }),
    ).toEqual({ source: "apurado", amount: 470 });
    expect(
      assessmentShown({ assessedAmount: null, estimatedAmount: 450 }),
    ).toEqual({ source: "estimado", amount: 450 });
    expect(
      assessmentShown({ assessedAmount: null, estimatedAmount: null }).amount,
    ).toBeNull();
  });
});

describe("formatRate", () => {
  it("fração em percentual pt-BR", () => {
    expect(formatRate(0.045)).toBe("4,50%");
    expect(formatRate(null)).toBe("—");
  });
});
