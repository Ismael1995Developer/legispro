import { describe, it, expect } from "vitest";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCode,
} from "./recovery-codes";

describe("generateRecoveryCodes", () => {
  it("gera 8 códigos por padrão, todos únicos, no formato XXXX-XXXX", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    for (const code of codes) {
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    }
  });

  it("nunca usa caracteres ambíguos (0/O/1/I)", () => {
    const codes = generateRecoveryCodes(50);
    const joined = codes.join("");
    expect(joined).not.toMatch(/[01OI]/);
  });

  it("respeita a contagem customizada", () => {
    expect(generateRecoveryCodes(3)).toHaveLength(3);
  });
});

describe("hashRecoveryCode / verifyRecoveryCode", () => {
  it("verifica corretamente um código contra seu próprio hash", async () => {
    const [code] = generateRecoveryCodes(1);
    const hash = await hashRecoveryCode(code);
    expect(hash).not.toBe(code);
    expect(await verifyRecoveryCode(code, hash)).toBe(true);
  });

  it("rejeita um código diferente", async () => {
    const [codeA, codeB] = generateRecoveryCodes(2);
    const hash = await hashRecoveryCode(codeA);
    expect(await verifyRecoveryCode(codeB, hash)).toBe(false);
  });

  it("aceita o código digitado sem hífen ou em minúsculas (normalização)", async () => {
    const [code] = generateRecoveryCodes(1);
    const hash = await hashRecoveryCode(code);
    const withoutHyphen = code.replace("-", "").toLowerCase();
    expect(await verifyRecoveryCode(withoutHyphen, hash)).toBe(true);
  });
});
