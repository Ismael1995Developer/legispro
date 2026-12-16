import { describe, expect, it } from "vitest";
import {
  closeAfterDefer,
  initialEligibleFrom,
  nextPromptAt,
  promptDue,
  type PromptState,
} from "./birth-date-prompt";

// Feature-074: lembrete opcional da data de nascimento (relógio controlado).
const H = 60 * 60 * 1000;
const ACTIVATED = new Date("2026-12-16T13:00:00.000Z");
const at = (hours: number, ms = 0) =>
  new Date(ACTIVATED.getTime() + hours * H + ms);
const human = { kind: "HUMAN", hasBirthDate: false, support: false };

function state(over: Partial<PromptState> = {}): PromptState {
  return {
    eligibleFrom: initialEligibleFrom(ACTIVATED, ACTIVATED),
    shownCount: 0,
    lastShownAt: null,
    deferredAt: null,
    reservedUntil: null,
    closedAt: null,
    ...over,
  };
}

describe("lembrete da data de nascimento — quando aparece", () => {
  it("47:59 depois da ativação não; 48:00 sim", () => {
    expect(promptDue(state(), human, at(47, 59 * 60 * 1000))).toBe(false);
    expect(promptDue(state(), human, at(48))).toBe(true);
  });

  it("conta antiga: 48 h depois da liberação", () => {
    const old = new Date("2025-01-01T00:00:00.000Z");
    expect(initialEligibleFrom(old, ACTIVATED)).toEqual(at(48));
  });

  it("depois de exibido às 48 h, só volta às 96 h e às 144 h; nunca uma 4ª vez", () => {
    const s1 = state({ shownCount: 1, lastShownAt: at(48) });
    expect(promptDue(s1, human, at(95))).toBe(false);
    expect(promptDue(s1, human, at(96))).toBe(true);
    const s2 = state({ shownCount: 2, lastShownAt: at(96) });
    expect(promptDue(s2, human, at(144))).toBe(true);
    const s3 = state({ shownCount: 3, lastShownAt: at(144) });
    expect(promptDue(s3, human, at(1000))).toBe(false);
    expect(nextPromptAt(s3)).toBeNull();
  });

  it("retorno tardio não acumula: uma exibição só, e 48 h a partir dela", () => {
    const late = state({ shownCount: 1, lastShownAt: at(48) });
    // Voltou 10 dias depois: aparece uma vez...
    expect(promptDue(late, human, at(48 + 240))).toBe(true);
    // ...e a próxima só 48 h depois dessa exibição.
    const after = state({ shownCount: 2, lastShownAt: at(288) });
    expect(promptDue(after, human, at(300))).toBe(false);
    expect(promptDue(after, human, at(336))).toBe(true);
  });

  it("'Agora não' espera 48 h a partir da resposta; a 3ª encerra com max", () => {
    const s = state({ shownCount: 1, lastShownAt: at(48), deferredAt: at(50) });
    expect(promptDue(s, human, at(96))).toBe(false);
    expect(promptDue(s, human, at(98))).toBe(true);
    expect(closeAfterDefer(2)).toBeNull();
    expect(closeAfterDefer(3)).toBe("max");
  });

  it("encerrado, com data, IA ou suporte: nunca", () => {
    expect(promptDue(state({ closedAt: at(1) }), human, at(100))).toBe(false);
    expect(promptDue(state(), { ...human, hasBirthDate: true }, at(100))).toBe(
      false,
    );
    expect(promptDue(state(), { ...human, kind: "AI" }, at(100))).toBe(false);
    expect(promptDue(state(), { ...human, support: true }, at(100))).toBe(
      false,
    );
    expect(promptDue(null, human, at(100))).toBe(false);
  });

  it("reservado por outra aba: espera a reserva vencer", () => {
    const s = state({ reservedUntil: at(48, 2 * 60 * 1000) });
    expect(promptDue(s, human, at(48, 60 * 1000))).toBe(false);
    expect(promptDue(s, human, at(48, 2 * 60 * 1000))).toBe(true);
  });
});
