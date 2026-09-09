import { describe, it, expect, beforeEach, afterEach } from "vitest";

const ORIGINAL_SECRET = process.env.JWT_SECRET;

describe("totp/crypto (segredo TOTP em repouso)", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret-nao-use-em-producao";
  });
  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_SECRET;
  });

  it("criptografa e descriptografa de volta o valor original (round-trip)", async () => {
    const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
    const plain = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptTotpSecret(plain);
    expect(encrypted).not.toBe(plain);
    expect(encrypted.startsWith("enc:v1:")).toBe(true);
    expect(decryptTotpSecret(encrypted)).toBe(plain);
  });

  it("gera ciphertexts diferentes para o mesmo segredo (IV aleatório)", async () => {
    const { encryptTotpSecret } = await import("./crypto");
    const a = encryptTotpSecret("mesmo-segredo");
    const b = encryptTotpSecret("mesmo-segredo");
    expect(a).not.toBe(b);
  });

  it("REJEITA texto puro no decrypt — nunca trata como segredo legado válido", async () => {
    const { decryptTotpSecret } = await import("./crypto");
    expect(() => decryptTotpSecret("JBSWY3DPEHPK3PXP")).toThrow();
  });

  it("falha alto quando JWT_SECRET não está definido", async () => {
    delete process.env.JWT_SECRET;
    const { encryptTotpSecret } = await import("./crypto");
    expect(() => encryptTotpSecret("qualquer-coisa")).toThrow();
  });

  it("dado adulterado (authTag inválido) falha ao descriptografar", async () => {
    const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
    const encrypted = encryptTotpSecret("valor-original");
    const tampered = encrypted.slice(0, -4) + "XXXX";
    expect(() => decryptTotpSecret(tampered)).toThrow();
  });

  it("chave derivada é isolada da usada por integracoes/crypto.ts (KEY_INFO distinto)", async () => {
    const totp = await import("./crypto");
    const google = await import("../../integracoes/crypto");
    const plain = "segredo-compartilhado-teste";
    const encryptedByTotp = totp.encryptTotpSecret(plain);
    // O decrypt do outro módulo aceita qualquer string sem prefixo "enc:v1:"
    // como texto legado — mas AMBOS usam o mesmo prefixo "enc:v1:", então a
    // prova real de isolamento é: decifrar com a chave errada nunca dá o
    // texto original (falha por authTag, já que as chaves divergem).
    expect(() => google.decryptSecret(encryptedByTotp)).toThrow();
  });
});
