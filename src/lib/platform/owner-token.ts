/**
 * Token de ENTRADA DO TITULAR (LeadForge "Abrir LegisPro", Feature-033.D2).
 * A LeadForge emite; o Legispro só confere:
 *
 *   base64url(JSON {aud:"owner", jti, tenantSlug, userEmail, iat, exp}) + "." +
 *   base64url(HMAC-SHA256(`${LEGISPRO_PLATFORM_SECRET}:owner`, parte1))
 *
 * - a chave da assinatura leva o sufixo `:owner`: um token de entrada de
 *   suporte do Master (`support-token.ts`, chave pura) NÃO vale aqui, e este
 *   não vale lá;
 * - assinatura conferida em tempo constante ANTES de ler o conteúdo;
 * - vale no máximo 300 s (5 min) e só até `exp`;
 * - amarrado ao usuário (`userEmail`) e ao escritório (`tenantSlug`);
 * - uso único: o `jti` é gravado em `OwnerEntry` (único) por quem consome.
 * Não é SSO OAuth: é um link de acesso assinado entre dois sistemas do mesmo dono.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const OWNER_TOKEN_MAX_TTL_S = 300;

export interface OwnerTokenPayload {
  aud: "owner";
  jti: string;
  tenantSlug: string;
  userEmail: string;
  iat: number;
  exp: number;
}

export type OwnerTokenCheck =
  | { ok: true; payload: OwnerTokenPayload }
  | { ok: false; reason: "malformed" | "signature" | "expired" | "ttl" };

const b64url = (buf: Buffer) => buf.toString("base64url");

/** Só para testes e para conferir o formato; quem emite é a LeadForge. */
export function signOwnerToken(
  payload: OwnerTokenPayload,
  secret: string,
): string {
  const body = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = b64url(
    createHmac("sha256", `${secret}:owner`).update(body).digest(),
  );
  return `${body}.${sig}`;
}

export function verifyOwnerToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
): OwnerTokenCheck {
  if (typeof token !== "string" || token.length > 2048) {
    return { ok: false, reason: "malformed" };
  }
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "malformed" };
  }
  const [body, sig] = parts as [string, string];
  const expected = createHmac("sha256", `${secret}:owner`)
    .update(body)
    .digest();
  let given: Buffer;
  try {
    given = Buffer.from(sig, "base64url");
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: "signature" };
  }
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  const p = payload as Partial<OwnerTokenPayload>;
  if (
    p.aud !== "owner" ||
    typeof p.jti !== "string" ||
    !/^[A-Za-z0-9_-]{16,64}$/.test(p.jti) ||
    typeof p.tenantSlug !== "string" ||
    !/^[a-z0-9-]{2,80}$/.test(p.tenantSlug) ||
    typeof p.userEmail !== "string" ||
    p.userEmail.length > 200 ||
    !p.userEmail.includes("@") ||
    !Number.isInteger(p.iat) ||
    !Number.isInteger(p.exp)
  ) {
    return { ok: false, reason: "malformed" };
  }
  if ((p.exp as number) - (p.iat as number) > OWNER_TOKEN_MAX_TTL_S) {
    return { ok: false, reason: "ttl" };
  }
  if ((p.exp as number) * 1000 <= nowMs) {
    return { ok: false, reason: "expired" };
  }
  return { ok: true, payload: p as OwnerTokenPayload };
}
