import { describe, it, expect } from "vitest";
import { computeEntryStatus } from "./entry-status";

const NOW = new Date(2026, 5, 17); // 17 de junho de 2026

describe("computeEntryStatus", () => {
  it("'pago' quando há paidAt (independe da data)", () => {
    expect(
      computeEntryStatus(new Date(2026, 5, 10), new Date(2026, 5, 11), NOW),
    ).toBe("pago");
  });

  it("'cancelado' prevalece sobre pagamento e vencimento", () => {
    expect(
      computeEntryStatus(
        new Date(2026, 5, 10),
        new Date(2026, 5, 11),
        NOW,
        new Date(2026, 5, 12),
      ),
    ).toBe("cancelado");
  });

  it("'vencido' quando o vencimento passou e não foi pago", () => {
    expect(computeEntryStatus(new Date(2026, 5, 16), null, NOW)).toBe(
      "vencido",
    );
  });

  it("'pendente' quando vence hoje", () => {
    expect(computeEntryStatus(new Date(2026, 5, 17), null, NOW)).toBe(
      "pendente",
    );
  });

  it("'pendente' quando vence no futuro", () => {
    expect(computeEntryStatus(new Date(2026, 5, 25), null, NOW)).toBe(
      "pendente",
    );
  });
});
