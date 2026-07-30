/**
 * Criptografia em repouso para os segredos do Google (client_secret e
 * refresh_token) guardados na tabela `Setting`. Chave derivada do JWT_SECRET
 * já existente (sem nova variável de ambiente obrigatória) — diferente do
 * fallback tolerante usado em auth.ts/google.ts, aqui a ausência de
 * JWT_SECRET falha alto, pois passaria a "proteger" segredos reais com uma
 * chave hardcoded conhecida (pior que texto puro).
 *
 * Compatível com valores legados em texto puro: `decryptSecret` devolve o
 * próprio valor quando não reconhece o prefixo `enc:v1:` — sem migração
 * manual, sem perda de dado. O valor é recriptografado na próxima escrita.
 */

import crypto from "crypto";

const PREFIX = "enc:v1:";
const ALGO = "aes-256-gcm";
const KEY_INFO = "agenda-google-settings-v1";

function deriveKey(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      "JWT_SECRET não configurado — obrigatório para criptografar segredos do Google.",
    );
  }
  return crypto.scryptSync(secret, KEY_INFO, 32);
}

export function encryptSecret(plain: string): string {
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

/** Aceita valor cifrado (`enc:v1:...`) OU texto puro legado (devolvido como está). */
export function decryptSecret(stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored;
  const [ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(":");
  if (!ivB64 || !tagB64 || !dataB64) return stored;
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
