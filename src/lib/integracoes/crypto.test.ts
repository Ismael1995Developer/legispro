import { describe, it, expect, beforeEach, afterEach } from "vitest";

const ORIGINAL_SECRET = process.env.JWT_SECRET;

describe("crypto (segredos do Google em repouso)", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret-nao-use-em-producao";
  });
  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_SECRET;
  });

  it("criptografa e descriptografa de volta o valor original (round-trip)", async () => {
    const { encryptSecret, decryptSecret } = await import("./crypto");
    const plain = "1//refresh-token-super-secreto";
    const encrypted = encryptSecret(plain);
    expect(encrypted).not.toBe(plain);
    expect(encrypted.startsWith("enc:v1:")).toBe(true);
    expect(decryptSecret(encrypted)).toBe(plain);
  });

  it("devolve texto puro legado sem alteração (sem prefixo enc:v1:)", async () => {
    const { decryptSecret } = await import("./crypto");
    expect(decryptSecret("1//legacy-plain-refresh-token")).toBe(
      "1//legacy-plain-refresh-token",
    );
  });

  it("gera ciphertexts diferentes para a mesma entrada (IV aleatório)", async () => {
    const { encryptSecret } = await import("./crypto");
    const a = encryptSecret("mesmo-segredo");
    const b = encryptSecret("mesmo-segredo");
    expect(a).not.toBe(b);
  });

  it("falha alto quando JWT_SECRET não está definido", async () => {
    delete process.env.JWT_SECRET;
    const { encryptSecret } = await import("./crypto");
    expect(() => encryptSecret("qualquer-coisa")).toThrow();
  });

  it("dado adulterado (authTag inválido) falha ao descriptografar", async () => {
    const { encryptSecret, decryptSecret } = await import("./crypto");
    const encrypted = encryptSecret("valor-original");
    const tampered = encrypted.slice(0, -4) + "XXXX";
    expect(() => decryptSecret(tampered)).toThrow();
  });
});
