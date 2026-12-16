/**
 * Feature-074 (decisão do dono, 2026-12-16): o titular que entra pela
 * LeadForge ("Abrir LegisPro") com a senha provisória da ponte define a
 * própria senha sem informar a atual, que ninguém conhece.
 *
 * A entrada por ticket já prova a conta (token de uso único, 5 min, preso a
 * usuário e escritório, emitido para quem entrou na LeadForge). Ao consumir o
 * ticket de quem ainda tem `mustChangePassword`, a rota grava esta marca:
 *
 *   `${userId}.${exp}.${base64url(HMAC-SHA256(segredo:owner-setpw, userId.exp))}`
 *
 * - vale 15 min e só para o mesmo usuário da sessão;
 * - cookie httpOnly; nunca vai na URL nem em log;
 * - sem a marca (login comum, senha temporária dada por um administrador),
 *   a troca continua exigindo a senha atual.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { getJwtSecret } from "@/lib/jwt-secret";

export const OWNER_SETPW_COOKIE = "lp_owner_setpw";
export const OWNER_SETPW_TTL_S = 15 * 60;

const VALUE_RE = /^([1-9]\d{0,9})\.(\d{10,13})\.([A-Za-z0-9_-]{43})$/;

function mac(userId: number, exp: number, secret: string): Buffer {
  return createHmac("sha256", `${secret}:owner-setpw`)
    .update(`${userId}.${exp}`)
    .digest();
}

export function signOwnerSetPassword(
  userId: number,
  nowMs: number = Date.now(),
  secret: string = getJwtSecret(),
): string {
  const exp = Math.floor(nowMs / 1000) + OWNER_SETPW_TTL_S;
  return `${userId}.${exp}.${mac(userId, exp, secret).toString("base64url")}`;
}

/** Marca válida, não vencida e do mesmo usuário da sessão. */
export function verifyOwnerSetPassword(
  value: string | undefined | null,
  userId: number,
  nowMs: number = Date.now(),
  secret: string = getJwtSecret(),
): boolean {
  if (typeof value !== "string") return false;
  const match = VALUE_RE.exec(value);
  if (!match) return false;
  const id = Number(match[1]);
  const exp = Number(match[2]);
  if (id !== userId) return false;
  if (exp * 1000 <= nowMs) return false;
  if (exp - Math.floor(nowMs / 1000) > OWNER_SETPW_TTL_S) return false;
  const given = Buffer.from(match[3]!, "base64url");
  const expected = mac(id, exp, secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
