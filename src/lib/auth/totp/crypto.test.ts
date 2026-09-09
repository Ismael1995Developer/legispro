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

    // >= 32 bytes de propósito — a rejeição precisa vir da chave errada
    // (authTag), não coincidir com a rejeição de chave fraca (testada à
    // parte abaixo), senão este teste passaria pelo motivo errado.
    process.env.TOTP_ENCRYPTION_KEY = "chave-rotacionada-nova-com-32-bytes-ok";
    expect(() => decryptTotpSecret(encrypted)).toThrow();
  });

  describe("validação de força mínima da chave (CONS-02, PR #7 review)", () => {
    it("REJEITA TOTP_ENCRYPTION_KEY com menos de 32 bytes", async () => {
      process.env.TOTP_ENCRYPTION_KEY = "muito-curta";
      expect(
        Buffer.byteLength(process.env.TOTP_ENCRYPTION_KEY, "utf8"),
      ).toBeLessThan(32);
      const { encryptTotpSecret } = await import("./crypto");
      expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
        /TOTP_ENCRYPTION_KEY fraco demais/,
      );
    });

    it("conta BYTES, não caracteres — string multibyte com .length < 32 mas >= 32 bytes reais é ACEITA (prova que não é `.length` sendo usado)", async () => {
      // Cada "á" ocupa 2 bytes em UTF-8, mas só 1 posição em `.length`
      // (UTF-16). 16 repetições: .length = 16 (pareceria fraco demais para
      // uma checagem ingênua por `.length`), byteLength = 32 (exatamente o
      // piso, deveria ser aceito). Byte length é SEMPRE >= .length para
      // qualquer string — por isso uma checagem de mínimo baseada em
      // `.length` só poderia rejeitar demais (falso negativo), nunca
      // aceitar de menos; este teste prova que o código não comete esse
      // erro na direção que prejudicaria um segredo multibyte válido.
      const multibyte = "á".repeat(16);
      expect(multibyte.length).toBe(16);
      expect(Buffer.byteLength(multibyte, "utf8")).toBe(32);
      process.env.TOTP_ENCRYPTION_KEY = multibyte;
      const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
      const encrypted = encryptTotpSecret("segredo-com-chave-multibyte");
      expect(decryptTotpSecret(encrypted)).toBe("segredo-com-chave-multibyte");
    });

    it("aceita uma chave com exatamente 32 bytes (piso, não estritamente maior)", async () => {
      const exactly32 = "a".repeat(32);
      expect(Buffer.byteLength(exactly32, "utf8")).toBe(32);
      process.env.TOTP_ENCRYPTION_KEY = exactly32;
      const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
      const encrypted = encryptTotpSecret("valor-com-chave-no-piso-minimo");
      expect(decryptTotpSecret(encrypted)).toBe(
        "valor-com-chave-no-piso-minimo",
      );
    });

    it("funciona normalmente com uma chave forte gerada aleatoriamente (>= 32 bytes)", async () => {
      const crypto = await import("crypto");
      process.env.TOTP_ENCRYPTION_KEY = crypto
        .randomBytes(32)
        .toString("base64");
      const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
      const encrypted = encryptTotpSecret("segredo-real");
      expect(decryptTotpSecret(encrypted)).toBe("segredo-real");
    });

    it("mensagem de erro de chave fraca nunca contém o valor da chave rejeitada", async () => {
      const weakSecret = "SEGREDO_FRACO_QUE_NUNCA_PODE_VAZAR";
      // Deliberadamente > 0 mas < 32 bytes só para este teste — o valor
      // literal (`weakSecret`) é o que a asserção abaixo garante nunca
      // aparecer na mensagem de erro.
      process.env.TOTP_ENCRYPTION_KEY = weakSecret.slice(0, 10);
      const { encryptTotpSecret } = await import("./crypto");
      try {
        encryptTotpSecret("qualquer-coisa");
        throw new Error("deveria ter lançado");
      } catch (error) {
        const message = (error as Error).message;
        expect(message).not.toContain(weakSecret);
        expect(message).not.toContain(process.env.TOTP_ENCRYPTION_KEY);
      }
    });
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
