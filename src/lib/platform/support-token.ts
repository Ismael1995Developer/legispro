/**
 * Token de ENTRADA DE SUPORTE do Master da LeadForge (Feature-030).
 *
 * A LeadForge (que controla a plataforma) emite e o Legispro só confere:
 *
 *   base64url(JSON {jti, tenantSlug, masterEmail, iat, exp}) + "." +
 *   base64url(HMAC-SHA256(LEGISPRO_PLATFORM_SECRET, parte1))
 *
 * - assinatura conferida em tempo constante ANTES de ler o conteúdo;
 * - vale no máximo 120 s (`exp - iat`) e só até `exp`;
 * - uso único: o `jti` é gravado em `SupportEntry` (único) por quem consome.
 * - `purpose` (Feature-047.5): ausente = suporte do Master; `"demo"` = entrada
 *   de demonstração de afiliado. Cada rota aceita só a sua finalidade.
 *
 * Nada aqui concede escrita: a sessão aberta com o token é somente leitura
 * (decisão do dono, 2026-11-12) — ver `auth.ts` e `middleware.ts`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SUPPORT_TOKEN_MAX_TTL_S = 120;

export interface SupportTokenPayload {
  jti: string;
  tenantSlug: string;
  masterEmail: string;
  iat: number;
  exp: number;
  purpose?: "demo";
}

export type SupportTokenCheck =
  | { ok: true; payload: SupportTokenPayload }
  | { ok: false; reason: "malformed" | "signature" | "expired" | "ttl" };

const b64url = (buf: Buffer) => buf.toString("base64url");

export function signSupportToken(
  payload: SupportTokenPayload,
  secret: string,
): string {
  const body = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = b64url(createHmac("sha256", secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifySupportToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
): SupportTokenCheck {
  if (typeof token !== "string" || token.length > 2048) {
    return { ok: false, reason: "malformed" };
  }
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "malformed" };
  }
  const [body, sig] = parts as [string, string];
  const expected = createHmac("sha256", secret).update(body).digest();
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
  const p = payload as Partial<SupportTokenPayload>;
  if (
    typeof p.jti !== "string" ||
    !/^[A-Za-z0-9_-]{16,64}$/.test(p.jti) ||
    typeof p.tenantSlug !== "string" ||
    !/^[a-z0-9-]{2,80}$/.test(p.tenantSlug) ||
    typeof p.masterEmail !== "string" ||
    p.masterEmail.length > 200 ||
    !Number.isInteger(p.iat) ||
    !Number.isInteger(p.exp) ||
    (p.purpose !== undefined && p.purpose !== "demo")
  ) {
    return { ok: false, reason: "malformed" };
  }
  if ((p.exp as number) - (p.iat as number) > SUPPORT_TOKEN_MAX_TTL_S) {
    return { ok: false, reason: "ttl" };
  }
  if ((p.exp as number) * 1000 <= nowMs) {
    return { ok: false, reason: "expired" };
  }
  return { ok: true, payload: p as SupportTokenPayload };
}
