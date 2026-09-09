/**
 * Códigos de recuperação do 2FA (OSS-A7) — 8 códigos de uso único, formato
 * XXXX-XXXX, mostrados ao usuário uma única vez na confirmação do
 * enrollment. Depois disso só existe o hash (bcrypt, via `hashPassword` de
 * auth.ts — mesmo algoritmo/custo já usado para senha, sem introduzir uma
 * segunda lib de hash).
 *
 * Ver docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md § 6.
 */
import crypto from "crypto";
import { hashPassword, verifyPassword } from "@/lib/auth";

const RECOVERY_CODE_COUNT = 8;
/** Sem 0/O/1/I — evita confusão visual ao digitar um código à mão. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const GROUP_LENGTH = 4;

function randomCode(): string {
  const chars = Array.from({ length: GROUP_LENGTH * 2 }, () => {
    const index = crypto.randomInt(0, ALPHABET.length);
    return ALPHABET[index];
  });
  return `${chars.slice(0, GROUP_LENGTH).join("")}-${chars.slice(GROUP_LENGTH).join("")}`;
}

/** Gera os códigos em texto puro — só existem em memória; o chamador deve
 * mostrá-los uma vez ao usuário e nunca logá-los ou persisti-los assim. */
export function generateRecoveryCodes(
  count: number = RECOVERY_CODE_COUNT,
): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    codes.add(randomCode());
  }
  return Array.from(codes);
}

export async function hashRecoveryCode(code: string): Promise<string> {
  return hashPassword(normalizeRecoveryCode(code));
}

export async function verifyRecoveryCode(
  code: string,
  hash: string,
): Promise<boolean> {
  return verifyPassword(normalizeRecoveryCode(code), hash);
}

/** Aceita o código com/sem hífen e em qualquer caixa — quem digita à mão
 * não deveria falhar por isso. Normaliza antes de hashear/comparar. */
function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/-/g, "");
}
