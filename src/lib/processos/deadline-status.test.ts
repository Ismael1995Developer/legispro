import { describe, it, expect } from "vitest";
import { computeDeadlineStatus } from "./deadline-status";

/**
 * Datas construídas com offset explícito (-03:00), nunca `new Date(y, m, d)`
 * (que usa o fuso LOCAL da máquina que roda o teste) — o próprio bug (BUG-005)
 * era uma dependência implícita do fuso do processo. Testar com instantes
 * inequívocos prova que o cálculo funciona igual em qualquer TZ de execução
 * (dev, CI, container de produção sem `TZ` configurado).
 */
function sp(dateStr: string, time = "12:00:00"): Date {
  return new Date(`${dateStr}T${time}-03:00`);
}

// Referência fixa: 17 de junho de 2026, meio-dia em São Paulo.
const NOW = sp("2026-06-17");

describe("computeDeadlineStatus", () => {
  it("'concluido' quando há completedAt (independe da data)", () => {
    expect(computeDeadlineStatus(sp("2026-06-10"), sp("2026-06-09"), NOW)).toBe(
      "concluido",
    );
  });

  it("'vencido' quando a data já passou", () => {
    expect(computeDeadlineStatus(sp("2026-06-16"), null, NOW)).toBe("vencido");
  });

  it("'urgente' quando faltam 0–2 dias", () => {
    expect(computeDeadlineStatus(sp("2026-06-17"), null, NOW)).toBe("urgente");
    expect(computeDeadlineStatus(sp("2026-06-19"), null, NOW)).toBe("urgente");
  });

  it("'proximo' quando faltam 3–7 dias", () => {
    expect(computeDeadlineStatus(sp("2026-06-20"), null, NOW)).toBe("proximo");
    expect(computeDeadlineStatus(sp("2026-06-24"), null, NOW)).toBe("proximo");
  });

  it("'no_prazo' quando faltam mais de 7 dias", () => {
    expect(computeDeadlineStatus(sp("2026-06-25"), null, NOW)).toBe("no_prazo");
  });

  describe("BUG-005 — prazo de data civil não pode deslocar um dia por fuso", () => {
    it("prazo cadastrado para HOJE (meio-dia -03:00) é 'urgente', nunca 'vencido', mesmo perto da virada UTC", () => {
      // 23h50 em São Paulo ainda é dia 9 lá, mas já é dia 10 em UTC — é
      // exatamente essa borda que o bug antigo (getters locais sobre um
      // instante UTC) classificava errado.
      const now = sp("2026-09-09", "23:50:00");
      const due = sp("2026-09-09"); // prazo do mesmo dia
      expect(computeDeadlineStatus(due, null, now)).toBe("urgente");
    });

    it("documenta por que a correção precisa estar na GRAVAÇÃO (parseBrazilDate), não só na leitura", () => {
      // new Date("2026-09-10") — o formato ANTIGO e buggy que `process-
      // repository.ts` gravava antes da correção. Esse instante
      // (2026-09-10T00:00:00Z) cai às 2026-09-09 21:00 em São Paulo: mesmo
      // com `daysUntil` já corrigido (lendo a data civil certa do instante
      // que existe), o valor gravado errado ainda representa o dia 9, não o
      // dia 10 pretendido pelo usuário — daysUntil não tem como "adivinhar"
      // uma intenção que já foi perdida na gravação. Por isso a correção de
      // verdade é `process-repository.ts` usar `parseBrazilDate` (meio-dia
      // -03:00) — nunca mais `new Date(dueDate)` puro.
      const legacyDue = new Date("2026-09-10"); // dia pretendido: 10
      const now = sp("2026-09-09", "12:00:00");
      // Sem a correção na gravação, o sistema já trata como "hoje" (dia 9)
      // um dia antes do que o usuário digitou.
      expect(computeDeadlineStatus(legacyDue, null, now)).toBe("urgente");

      // Com a gravação corrigida (parseBrazilDate — meio-dia -03:00), no
      // mesmo `now`, o prazo do dia 10 ainda está a 1 dia de distância.
      const fixedDue = sp("2026-09-10");
      expect(computeDeadlineStatus(fixedDue, null, now)).toBe("urgente");
      // ...e um dia antes disso, já aparece corretamente como "não vencido
      // ainda hoje" em vez de prematuramente vencido.
      const dayBefore = sp("2026-09-08", "12:00:00");
      expect(computeDeadlineStatus(fixedDue, null, dayBefore)).toBe("urgente");
    });

    it("prazo gravado com parseBrazilDate (meio-dia -03:00, formato corrigido) fecha exatamente no dia certo", () => {
      const dueFixed = sp("2026-09-10"); // equivalente a parseBrazilDate("2026-09-10")
      const now = sp("2026-09-10", "08:00:00");
      expect(computeDeadlineStatus(dueFixed, null, now)).toBe("urgente");
    });
  });
});
