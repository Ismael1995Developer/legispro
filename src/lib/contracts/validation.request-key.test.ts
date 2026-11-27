/**
 * BUG-001 — formato da chave de idempotência da assinatura de contrato.
 */
import { describe, expect, it } from "vitest";
import { signContractSchema } from "./validation";

const base = {
  clientId: 1,
  area: "civil",
  signedAt: "2026-11-20",
  reminderDays: 7,
};

describe("signContractSchema.requestKey — BUG-001", () => {
  it("aceita a chave do formulário (32 hex) e a ausência de chave", () => {
    expect(
      signContractSchema.safeParse({ ...base, requestKey: "ab12".repeat(8) })
        .success,
    ).toBe(true);
    expect(signContractSchema.safeParse(base).success).toBe(true);
    expect(
      signContractSchema.safeParse({ ...base, requestKey: "" }).success,
    ).toBe(true);
  });

  it("recusa chave curta, longa ou com caracteres fora do formato", () => {
    for (const requestKey of [
      "curta",
      "x".repeat(101),
      "a".repeat(20) + ";drop",
    ]) {
      expect(
        signContractSchema.safeParse({ ...base, requestKey }).success,
      ).toBe(false);
    }
  });
});
