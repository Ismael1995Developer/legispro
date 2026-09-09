import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import crypto from "node:crypto";

const ORIGINAL_KEY = process.env.TOTP_ENCRYPTION_KEY;
const ORIGINAL_KEY_FILE = process.env.TOTP_ENCRYPTION_KEY_FILE;
const ORIGINAL_JWT_SECRET = process.env.JWT_SECRET;

/** Chave válida: 32 bytes aleatórios reais, Base64 canônico — o único
 * formato aceito desde a correção do review (Codex, PR #9). */
function validKey(): string {
  return crypto.randomBytes(32).toString("base64");
}

describe("totp/crypto (segredo TOTP em repouso — Base64 canônico de 32 bytes)", () => {
  let tmpDir: string | undefined;

  beforeEach(() => {
    process.env.TOTP_ENCRYPTION_KEY = validKey();
    delete process.env.TOTP_ENCRYPTION_KEY_FILE;
    // Presente e DIFERENTE de TOTP_ENCRYPTION_KEY de propósito — prova que
    // o módulo não lê JWT_SECRET em nenhum caminho (CONS-02: chave
    // dedicada, não mais derivada da sessão).
    process.env.JWT_SECRET = "outro-secret-nao-relacionado-a-totp";
  });
  afterEach(() => {
    process.env.TOTP_ENCRYPTION_KEY = ORIGINAL_KEY;
    process.env.TOTP_ENCRYPTION_KEY_FILE = ORIGINAL_KEY_FILE;
    process.env.JWT_SECRET = ORIGINAL_JWT_SECRET;
    if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
    tmpDir = undefined;
  });

  // 1 + 9 — chave Base64 de 32 bytes aleatórios funciona ponta a ponta.
  it("1/9 — chave Base64 de 32 bytes aleatórios: encrypt -> decrypt round-trip PASS", async () => {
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
    expect(process.env.JWT_SECRET).toBeTruthy();
    const { encryptTotpSecret } = await import("./crypto");
    expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
      /TOTP_ENCRYPTION_KEY/,
    );
  });

  // 11 — ciphertext adulterado -> FAIL
  it("11 — dado adulterado (authTag inválido) falha ao descriptografar", async () => {
    const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
    const encrypted = encryptTotpSecret("valor-original");
    const tampered = encrypted.slice(0, -4) + "XXXX";
    expect(() => decryptTotpSecret(tampered)).toThrow();
  });

  // 10 — chave diferente -> FAIL (prova de rotação independente: a chave
  // antiga nunca decifra o que foi cifrado com a nova, e vice-versa).
  it("10 — mudar TOTP_ENCRYPTION_KEY para outra chave válida invalida segredos cifrados com a anterior", async () => {
    const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
    const encrypted = encryptTotpSecret("valor-a-rotacionar");

    process.env.TOTP_ENCRYPTION_KEY = validKey(); // outra chave válida, mas diferente
    expect(() => decryptTotpSecret(encrypted)).toThrow();
  });

  // 13 — JWT_SECRET não influencia TOTP em nenhum caminho.
  it("13 — chave derivada é isolada da usada por integracoes/crypto.ts (JWT_SECRET nunca entra no caminho TOTP)", async () => {
    const totp = await import("./crypto");
    const google = await import("../../integracoes/crypto");
    const plain = "segredo-compartilhado-teste";
    const encryptedByTotp = totp.encryptTotpSecret(plain);
    // google/crypto.ts deriva de JWT_SECRET; totp/crypto.ts usa
    // TOTP_ENCRYPTION_KEY diretamente — decifrar com a chave errada nunca
    // dá o texto original (falha por authTag).
    expect(() => google.decryptSecret(encryptedByTotp)).toThrow();
  });

  describe("validação canônica da chave (Codex review, PR #9 — P2)", () => {
    // 2 — exatamente 31 bytes em Base64 -> REJECT
    it("2 — REJEITA Base64 canônico de exatamente 31 bytes (1 a menos que o exigido)", async () => {
      process.env.TOTP_ENCRYPTION_KEY = crypto
        .randomBytes(31)
        .toString("base64");
      const { encryptTotpSecret } = await import("./crypto");
      expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
        /TOTP_ENCRYPTION_KEY inválido/,
      );
    });

    // 3 — exatamente 33 bytes em Base64 -> REJECT
    it("3 — REJEITA Base64 canônico de exatamente 33 bytes (1 a mais que o exigido)", async () => {
      process.env.TOTP_ENCRYPTION_KEY = crypto
        .randomBytes(33)
        .toString("base64");
      const { encryptTotpSecret } = await import("./crypto");
      expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
        /TOTP_ENCRYPTION_KEY inválido/,
      );
    });

    // 4 — string humana com 32+ caracteres -> REJECT
    it("4 — REJEITA frase humana com 32+ caracteres (não é Base64, é texto legível)", async () => {
      process.env.TOTP_ENCRYPTION_KEY =
        "esta e uma frase humana bem longa e facil de lembrar!!";
      expect(process.env.TOTP_ENCRYPTION_KEY.length).toBeGreaterThanOrEqual(32);
      const { encryptTotpSecret } = await import("./crypto");
      expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
        /TOTP_ENCRYPTION_KEY inválido/,
      );
    });

    // 5 — caracteres Unicode repetidos -> REJECT (este é o caso exato que o
    // review pegou: 32 BYTES em UTF-8, entropia real de poucos bits, e
    // nem sequer está no alfabeto Base64 — reprovado já no charset).
    it("5 — REJEITA caractere Unicode repetido mesmo ocupando exatamente 32 bytes em UTF-8 (caso do review: baixa entropia real)", async () => {
      const lowEntropy = "á".repeat(16); // 16 × 2 bytes UTF-8 = 32 bytes, 1 único caractere repetido
      expect(Buffer.byteLength(lowEntropy, "utf8")).toBe(32);
      process.env.TOTP_ENCRYPTION_KEY = lowEntropy;
      const { encryptTotpSecret } = await import("./crypto");
      expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
        /TOTP_ENCRYPTION_KEY inválido/,
      );
    });

    // 6 — Base64 malformado -> REJECT (dois casos: charset inválido, e o
    // caso clássico de padding não-canônico que Buffer.from tolera em
    // silêncio — "AB==" decodifica pro mesmo byte que "AA==", só esta
    // última é a forma canônica).
    it("6a — REJEITA Base64 com caractere fora do alfabeto", async () => {
      const base = crypto.randomBytes(32).toString("base64");
      process.env.TOTP_ENCRYPTION_KEY = base.slice(0, -2) + "!!";
      const { encryptTotpSecret } = await import("./crypto");
      expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
        /TOTP_ENCRYPTION_KEY inválido/,
      );
    });

    it("6b — REJEITA Base64 com padding não-canônico (bits de padding não-zero, tolerado por Buffer.from mas não é a forma canônica)", async () => {
      // "AB==" decodifica para 1 byte (0x00) — o mesmo que "AA==" — mas só
      // "AA==" é a representação canônica; qualquer decoder estrito
      // (round-trip) rejeita "AB==". Curto demais para ser uma chave TOTP
      // válida de qualquer forma, mas prova que o round-trip pega esse
      // padrão antes mesmo de chegar na checagem de tamanho.
      process.env.TOTP_ENCRYPTION_KEY = "AB==";
      const { encryptTotpSecret } = await import("./crypto");
      expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
        /TOTP_ENCRYPTION_KEY inválido/,
      );
    });

    // 7 — string vazia -> REJECT
    it("7 — REJEITA string vazia", async () => {
      process.env.TOTP_ENCRYPTION_KEY = "";
      const { encryptTotpSecret } = await import("./crypto");
      expect(() => encryptTotpSecret("qualquer-coisa")).toThrow(
        /TOTP_ENCRYPTION_KEY/,
      );
    });

    // 8 — secret file com newline final -> PASS após trim seguro.
    it("8 — TOTP_ENCRYPTION_KEY_FILE com newline final no arquivo é aceito após trim (chave continua válida)", async () => {
      tmpDir = mkdtempSync(join(tmpdir(), "legispro-totp-key-"));
      const file = join(tmpDir, "totp_encryption_key");
      const key = validKey();
      writeFileSync(file, key + "\n", "utf8");

      delete process.env.TOTP_ENCRYPTION_KEY;
      process.env.TOTP_ENCRYPTION_KEY_FILE = file;

      const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
      const encrypted = encryptTotpSecret("segredo-via-arquivo");
      expect(decryptTotpSecret(encrypted)).toBe("segredo-via-arquivo");
    });

    // 12 — mensagem de erro nunca contém a chave recebida (cobre os dois
    // caminhos de erro: ausente/vazio e formato inválido).
    it("12a — mensagem de erro de chave ausente não vaza nenhum segredo (não há o que vazar, mas confirma que a msg é genérica)", async () => {
      delete process.env.TOTP_ENCRYPTION_KEY;
      const { encryptTotpSecret } = await import("./crypto");
      try {
        encryptTotpSecret("qualquer-coisa");
        throw new Error("deveria ter lançado");
      } catch (error) {
        expect((error as Error).message).not.toContain("qualquer-coisa");
      }
    });

    it("12b — mensagem de erro de chave inválida NUNCA contém o valor rejeitado", async () => {
      const rejected = "esta-string-nunca-pode-aparecer-na-mensagem-de-erro";
      process.env.TOTP_ENCRYPTION_KEY = rejected;
      const { encryptTotpSecret } = await import("./crypto");
      try {
        encryptTotpSecret("qualquer-coisa");
        throw new Error("deveria ter lançado");
      } catch (error) {
        expect((error as Error).message).not.toContain(rejected);
      }
    });

    it("aceita uma chave forte real gerada por crypto.randomBytes(32) — o formato operacional recomendado (openssl rand -base64 32)", async () => {
      process.env.TOTP_ENCRYPTION_KEY = validKey();
      const { encryptTotpSecret, decryptTotpSecret } = await import("./crypto");
      const encrypted = encryptTotpSecret("segredo-real");
      expect(decryptTotpSecret(encrypted)).toBe("segredo-real");
    });
  });
});
