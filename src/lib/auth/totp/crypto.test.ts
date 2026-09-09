import { describe, it, expect, beforeEach, afterEach } from "vitest";

const ORIGINAL_KEY = process.env.TOTP_ENCRYPTION_KEY;
const ORIGINAL_JWT_SECRET = process.env.JWT_SECRET;

describe("totp/crypto (segredo TOTP em repouso)", () => {
  beforeEach(() => {
    process.env.TOTP_ENCRYPTION_KEY = "test-totp-key-nao-use-em-producao";
    // Presente e DIFERENTE de TOTP_ENCRYPTION_KEY de propósito — prova que
    // o módulo não lê JWT_SECRET em nenhum caminho (CONS-02: chave
    // dedicada, não mais derivada da sessão).
    process.env.JWT_SECRET = "outro-secret-nao-relacionado-a-totp";
  });
  afterEach(() => {
    process.env.TOTP_ENCRYPTION_KEY = ORIGINAL_KEY;
    process.env.JWT_SECRET = ORIGINAL_JWT_SECRET;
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

  it("falha alto quando TOTP_ENCRYPTION_KEY não está definido — mesmo com JWT_SECRET presente", async () => {
    delete process.env.TOTP_ENCRYPTION_KEY;
    // JWT_SECRET continua definido (do beforeEach) — confirma que o módulo
    // não cai de volta para ele silenciosamente.
    expect(process.env.JWT_SECRET).toBeTruthy();
    const { encryptTotpSecret } = await import("./crypto");
    expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
      /TOTP_ENCRYPTION_KEY/,
    );
  });

  it("dado adulterado (authTag inválido) falha ao descriptografar", async () => {
    const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
    const encrypted = encryptTotpSecret("valor-original");
    const tampered = encrypted.slice(0, -4) + "XXXX";
    expect(() => decryptTotpSecret(tampered)).toThrow();
  });

  it("mudar TOTP_ENCRYPTION_KEY invalida segredos cifrados com a chave anterior (prova de rotação independente)", async () => {
    const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
    const encrypted = encryptTotpSecret("valor-a-rotacionar");

    process.env.TOTP_ENCRYPTION_KEY = "chave-rotacionada-nova";
    expect(() => decryptTotpSecret(encrypted)).toThrow();
  });

  it("chave derivada é isolada da usada por integracoes/crypto.ts (segredo de origem totalmente diferente, não só KEY_INFO)", async () => {
    const totp = await import("./crypto");
    const google = await import("../../integracoes/crypto");
    const plain = "segredo-compartilhado-teste";
    const encryptedByTotp = totp.encryptTotpSecret(plain);
    // google/crypto.ts deriva de JWT_SECRET; totp/crypto.ts deriva de
    // TOTP_ENCRYPTION_KEY (valores diferentes neste teste) — decifrar com a
    // chave errada nunca dá o texto original (falha por authTag).
    expect(() => google.decryptSecret(encryptedByTotp)).toThrow();
  });
});
