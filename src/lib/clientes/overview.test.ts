import { describe, expect, it } from "vitest";
import { lastContactLabel, nextCommitmentLabel } from "./overview";

const now = new Date("2026-11-25T15:00:00Z");

describe("lastContactLabel", () => {
  it("diz hoje, um dia e vários dias", () => {
    expect(lastContactLabel(null, now)).toBe("Sem registro");
    expect(lastContactLabel(new Date("2026-11-25T12:00:00Z"), now)).toBe(
      "Hoje",
    );
    expect(lastContactLabel(new Date("2026-11-24T15:00:00Z"), now)).toBe(
      "Há 1 dia",
    );
    expect(lastContactLabel(new Date("2026-11-10T15:00:00Z"), now)).toBe(
      "Há 15 dias",
    );
  });
});

describe("nextCommitmentLabel", () => {
  it("formata o dia em São Paulo ou avisa que não há", () => {
    expect(nextCommitmentLabel(null)).toBe("Nenhum");
    expect(nextCommitmentLabel(new Date("2026-12-02T15:00:00Z"))).toBe(
      "02/12/2026",
    );
  });
});
