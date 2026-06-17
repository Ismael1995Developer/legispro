import { describe, it, expect } from "vitest";
import { computeDeadlineStatus } from "./deadline-status";

// Referência fixa: 17 de junho de 2026 (mês 5 = junho, 0-indexado).
const NOW = new Date(2026, 5, 17);

describe("computeDeadlineStatus", () => {
  it("'concluido' quando há completedAt (independe da data)", () => {
    expect(
      computeDeadlineStatus(new Date(2026, 5, 10), new Date(2026, 5, 9), NOW),
    ).toBe("concluido");
  });

  it("'vencido' quando a data já passou", () => {
    expect(computeDeadlineStatus(new Date(2026, 5, 16), null, NOW)).toBe(
      "vencido",
    );
  });

  it("'urgente' quando faltam 0–2 dias", () => {
    expect(computeDeadlineStatus(new Date(2026, 5, 17), null, NOW)).toBe(
      "urgente",
    );
    expect(computeDeadlineStatus(new Date(2026, 5, 19), null, NOW)).toBe(
      "urgente",
    );
  });

  it("'proximo' quando faltam 3–7 dias", () => {
    expect(computeDeadlineStatus(new Date(2026, 5, 20), null, NOW)).toBe(
      "proximo",
    );
    expect(computeDeadlineStatus(new Date(2026, 5, 24), null, NOW)).toBe(
      "proximo",
    );
  });

  it("'no_prazo' quando faltam mais de 7 dias", () => {
    expect(computeDeadlineStatus(new Date(2026, 5, 25), null, NOW)).toBe(
      "no_prazo",
    );
  });
});
