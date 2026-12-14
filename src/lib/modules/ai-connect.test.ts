import { describe, expect, it } from "vitest";
import { sameEntitlements } from "./bridge-sync";
import {
  aiAgentLimit,
  hasFeature,
  normalizeFeatures,
  normalizeLimits,
} from "./entitlements";

const MALFORMED = [
  null,
  undefined,
  "ai_connect",
  3,
  [],
  ["ai_connect"],
  {},
  { features: "ai_connect", limits: "9" },
  { features: { ai_connect: true }, limits: { aiAgents: "9" } },
  { modules: ["ai_connect"], limits: { aiAgents: -1 } },
  { modules: ["essencial"], limits: { aiAgents: 1.5 } },
];

describe("ai_connect — desligado por padrão", () => {
  it("nulo, ausente ou malformado nega o recurso e zera o limite", () => {
    for (const raw of MALFORMED) {
      expect(hasFeature(raw, "ai_connect")).toBe(false);
      expect(aiAgentLimit(raw)).toBe(0);
    }
  });

  it("só liga com a lista e o número gravados", () => {
    const raw = { features: ["ai_connect"], limits: { aiAgents: 2 } };
    expect(hasFeature(raw, "ai_connect")).toBe(true);
    expect(aiAgentLimit(raw)).toBe(2);
  });

  it("ponte: ausente = desligado; valor desconhecido = inválido", () => {
    expect(normalizeFeatures(undefined)).toEqual([]);
    expect(normalizeFeatures([])).toEqual([]);
    expect(normalizeFeatures(["ai_connect", "ai_connect"])).toEqual([
      "ai_connect",
    ]);
    for (const bad of [null, "ai_connect", ["xpto"], ["ai_connect", 1], {}]) {
      expect(normalizeFeatures(bad)).toBeNull();
    }
  });

  it("ponte: limits.aiAgents aceita inteiro a partir de 0", () => {
    expect(normalizeLimits({ aiAgents: 0 })).toEqual({ aiAgents: 0 });
    expect(normalizeLimits({ users: 3, aiAgents: 2 })).toEqual({
      users: 3,
      aiAgents: 2,
    });
    for (const aiAgents of [-1, 1.5, "2", null]) {
      expect(normalizeLimits({ aiAgents })).toBeNull();
    }
  });

  it("ligar ou desligar conta como mudança de direito", () => {
    const off = { modules: ["essencial"] };
    const on = { modules: ["essencial"], features: ["ai_connect"] };
    expect(sameEntitlements(off, on)).toBe(false);
    expect(sameEntitlements(off, { ...off, features: [] })).toBe(true);
    expect(sameEntitlements(on, { ...on })).toBe(true);
  });
});
