import { afterEach, describe, expect, it } from "vitest";
import { countOnline, recordPresence, resetPresenceForTests } from "./presence";

const MINUTE = 60_000;

describe("presença no painel", () => {
  afterEach(() => {
    resetPresenceForTests();
  });

  it("conta quem pingou nos últimos 2 minutos, uma vez por pessoa", () => {
    const now = 1_000_000;
    recordPresence("1", now);
    recordPresence("1", now + 10_000);
    recordPresence("2", now);
    expect(countOnline(now + MINUTE)).toBe(2);
  });

  it("deixa de contar depois de 2 minutos e some depois de 3", () => {
    const now = 1_000_000;
    recordPresence("1", now);
    expect(countOnline(now + 2 * MINUTE + 1)).toBe(0);
    recordPresence("2", now + 2 * MINUTE + 1);
    expect(countOnline(now + 3 * MINUTE + 1)).toBe(1);
  });

  it("ignora id vazio", () => {
    recordPresence("  ", 1);
    expect(countOnline(1)).toBe(0);
  });
});
