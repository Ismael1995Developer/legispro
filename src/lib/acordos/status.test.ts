import { describe, expect, it } from "vitest";
import { computeAgreementStatus, installmentDueDate } from "./status";

const NOW = new Date("2026-08-04T15:00:00-03:00");

describe("computeAgreementStatus", () => {
  it("deriva previsto, pendente e atrasado no fuso de São Paulo", () => {
    expect(
      computeAgreementStatus(
        new Date("2026-08-05T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("previsto");
    expect(
      computeAgreementStatus(
        new Date("2026-08-04T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("pendente");
    expect(
      computeAgreementStatus(
        new Date("2026-08-03T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("atrasado");
  });

  it("prioriza cancelamento e pagamento", () => {
    const due = new Date("2026-08-01T12:00:00-03:00");
    expect(computeAgreementStatus(due, NOW, null, NOW)).toBe("pago");
    expect(computeAgreementStatus(due, NOW, NOW, NOW)).toBe("cancelado");
  });
});

describe("installmentDueDate", () => {
  it("mantém o último dia possível nos vencimentos mensais", () => {
    expect(
      installmentDueDate("2026-01-31", 1, "monthly").toISOString(),
    ).toContain("2026-02-28");
  });

  it("gera periodicidade semanal e quinzenal", () => {
    expect(
      installmentDueDate("2026-08-04", 1, "weekly").toISOString(),
    ).toContain("2026-08-11");
    expect(
      installmentDueDate("2026-08-04", 1, "fortnightly").toISOString(),
    ).toContain("2026-08-18");
  });
});
