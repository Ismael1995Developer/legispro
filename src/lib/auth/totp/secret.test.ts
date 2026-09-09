import { describe, it, expect } from "vitest";
import {
  TOTP_DIGITS,
  buildTotpOtpauthUri,
  generateTotpSecret,
  generateTotpTokenForTests,
  verifyTotpToken,
} from "./secret";

describe("generateTotpSecret", () => {
  it("gera um segredo Base32 com pelo menos 128 bits (16+ bytes)", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    // Base32: cada char codifica 5 bits — 26 chars ~= 162 bits.
    expect(secret.length).toBeGreaterThanOrEqual(26);
  });

  it("gera segredos diferentes a cada chamada", () => {
    const a = generateTotpSecret();
    const b = generateTotpSecret();
    expect(a).not.toBe(b);
  });
});

describe("buildTotpOtpauthUri", () => {
  it("monta uma URI otpauth://totp com issuer LegisPro e o secret informado", () => {
    const uri = buildTotpOtpauthUri({
      secret: "JBSWY3DPEHPK3PXP",
      accountLabel: "usuario@example.com",
    });
    expect(uri).toMatch(/^otpauth:\/\/totp\//);
    expect(uri).toContain("LegisPro");
    expect(uri).toContain("secret=JBSWY3DPEHPK3PXP");
  });
});

describe("verifyTotpToken", () => {
  it("aceita um código gerado com o mesmo segredo, no mesmo instante", async () => {
    const secret = generateTotpSecret();
    const token = await generateTotpTokenForTests({ secret });
    const result = await verifyTotpToken({ secret, token });
    expect(result.valid).toBe(true);
    expect(result.timeStep).not.toBeNull();
  });

  it("rejeita um código com todos os dígitos errados", async () => {
    const secret = generateTotpSecret();
    const token = await generateTotpTokenForTests({ secret });
    const wrongToken = token
      .split("")
      .map((d) => String((Number(d) + 5) % 10))
      .join("");
    const result = await verifyTotpToken({ secret, token: wrongToken });
    expect(result.valid).toBe(false);
    expect(result.timeStep).toBeNull();
  });

  it("rejeita um código gerado com um segredo diferente", async () => {
    const secretA = generateTotpSecret();
    const secretB = generateTotpSecret();
    const token = await generateTotpTokenForTests({ secret: secretA });
    const result = await verifyTotpToken({ secret: secretB, token });
    expect(result.valid).toBe(false);
  });

  it("tem exatamente 6 dígitos (padrão Google Authenticator/Authy)", async () => {
    expect(TOTP_DIGITS).toBe(6);
    const secret = generateTotpSecret();
    const token = await generateTotpTokenForTests({ secret });
    expect(token).toMatch(/^\d{6}$/);
  });

  it("aceita um código levemente atrasado (clock skew, dentro da tolerância)", async () => {
    const secret = generateTotpSecret();
    const nowSeconds = Math.floor(Date.now() / 1000);
    // Gera o código para 20s atrás (mesma janela de 30s ou a anterior,
    // dependendo do alinhamento) — dentro da tolerância de 30s configurada.
    const pastToken = await generateTotpTokenForTests({
      secret,
      epoch: nowSeconds - 20,
    });
    const result = await verifyTotpToken({
      secret,
      token: pastToken,
      epoch: nowSeconds,
    });
    expect(result.valid).toBe(true);
  });

  it("NUNCA lança para um token malformado — devolve valid:false (ex.: código de recuperação digitado no campo errado)", async () => {
    const secret = generateTotpSecret();
    const result = await verifyTotpToken({ secret, token: "ABCD-1234" });
    expect(result).toEqual({ valid: false, timeStep: null });
  });

  it("REJEITA um código de time step já usado (proteção contra replay)", async () => {
    const secret = generateTotpSecret();
    const token = await generateTotpTokenForTests({ secret });
    const first = await verifyTotpToken({ secret, token });
    expect(first.valid).toBe(true);

    const replay = await verifyTotpToken({
      secret,
      token,
      afterTimeStep: first.timeStep!,
    });
    expect(replay.valid).toBe(false);
  });
});
