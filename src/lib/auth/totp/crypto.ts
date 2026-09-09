/**
 * Criptografia em repouso do segredo TOTP (OSS-A7 — fundação de 2FA). Mesma
 * técnica comprovada de src/lib/integracoes/crypto.ts (AES-256-GCM, chave
 * derivada via scrypt do JWT_SECRET já obrigatório — sem nova env var
 * obrigatória), com KEY_INFO próprio para separação de domínio: comprometer
 * a chave derivada de um dos dois módulos nunca dá a chave do outro.
 *
 * Deliberadamente NÃO reaproveita o helper de integracoes/crypto.ts — no
 * módulo mais sensível do sistema (autenticação), um arquivo pequeno e
 * auditável sozinho vale mais que evitar ~15 linhas de duplicação com um
 * módulo de outro domínio. Ver docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md § 3.
 *
 * Ao contrário de integracoes/crypto.ts, NÃO há fallback de texto puro no
 * decrypt: segredo TOTP é 100% novo (não existe dado legado não cifrado a
 * ser compatível), então um valor fora do formato esperado é sempre erro
 * (fail-closed), nunca tratado como segredo válido.
 */
import crypto from "crypto";
import { getJwtSecret } from "@/lib/jwt-secret";

const PREFIX = "enc:v1:";
const ALGO = "aes-256-gcm";
const KEY_INFO = "legispro-totp-secret-v1";

function deriveKey(): Buffer {
  return crypto.scryptSync(getJwtSecret(), KEY_INFO, 32);
}

export function encryptTotpSecret(plain: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return (
    PREFIX +
    [iv, authTag, ciphertext].map((b) => b.toString("base64")).join(":")
  );
}

export function decryptTotpSecret(stored: string): string {
  if (!stored.startsWith(PREFIX)) {
    throw new Error(
      "Segredo TOTP em formato inesperado (não começa com enc:v1:) — recusado por segurança, nunca tratado como texto puro.",
    );
  }
  const [ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(":");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Segredo TOTP corrompido (partes ausentes).");
  }
  const key = deriveKey();
  const decipher = crypto.createDecipheriv(
    ALGO,
    key,
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return plain.toString("utf8");
}
