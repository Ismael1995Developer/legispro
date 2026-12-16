import { describe, expect, it } from "vitest";
import { formatTrialEnd, parseTrialEndsAt, trialEndNotice } from "./trial-end";

// Feature-074: caso de referência — liberado às 10h de 16/12/2026 (São
// Paulo), fim às 10h de 23/12/2026 (13:00 UTC).
const END = new Date("2026-12-23T13:00:00.000Z");

describe("parseTrialEndsAt", () => {
  it("ISO válido grava; null apaga; ausente ou inválido não muda nada", () => {
    expect(parseTrialEndsAt("2026-12-23T13:00:00.000Z")).toEqual(END);
    expect(parseTrialEndsAt(null)).toBeNull();
    expect(parseTrialEndsAt(undefined)).toBeUndefined();
    expect(parseTrialEndsAt("amanhã")).toBeUndefined();
    expect(parseTrialEndsAt(123)).toBeUndefined();
    expect(parseTrialEndsAt("x".repeat(41))).toBeUndefined();
  });
});

describe("aviso do fim do teste", () => {
  it("mostra a data no horário de Brasília", () => {
    expect(formatTrialEnd(END)).toBe("23/12/2026 às 10:00");
  });

  it("até 09:59:59 está ativo; às 10:00 terminou, sem apagar dado", () => {
    expect(trialEndNotice(END, new Date("2026-12-23T12:59:59.000Z"))).toEqual({
      tone: "active",
      text: "Teste grátis até 23/12/2026 às 10:00 (horário de Brasília).",
    });
    expect(trialEndNotice(END, END)?.tone).toBe("ended");
    expect(trialEndNotice(END, END)?.text).toContain("dados continuam");
  });

  it("sem fim gravado não há aviso", () => {
    expect(trialEndNotice(null, END)).toBeNull();
  });
});
