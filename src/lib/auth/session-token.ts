/**
 * SEC-002 (docs/reliability/SECURITY.md) — o JWT da sessão tem finalidade
 * explícita. Antes, `verifyToken` aceitava QUALQUER JWT assinado com o
 * segredo, inclusive o "state" do OAuth do Google (role ADMIN, 10 min, que
 * trafega em URL), que então funcionava como sessão de administrador.
 *
 * Regras:
 *   - assinatura e verificação só em HS256 (algoritmo fixo);
 *   - o token precisa ter `exp` (sem expiração não vale);
 *   - `typ` precisa ser "session". Token com `purpose` (state OAuth antigo)
 *     é sempre recusado;
 *   - os campos de sessão (`userId` inteiro > 0, `email`, `role`) precisam
 *     existir com o tipo certo.
 *
 * Transição: sessões emitidas antes desta correção não têm `typ`. São aceitas
 * só se tiverem o formato completo de sessão e nenhum `purpose` — o state
 * OAuth nunca teve `email`, e o novo é assinado com outra chave
 * (`getPurposeKey`). Travas extras e data de expiração do ramo LEGADO:
 * ver `LEGACY_SESSION_SUNSET` abaixo. Depois dela, remover o ramo.
 *
 * Arquivo sem dependência de `auth.ts`/`next/headers`, para que
 * `platform/support-session.ts` use a mesma verificação sem ciclo.
 */
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "@/lib/jwt-secret";

export const SESSION_TOKEN_TYPE = "session";
const ALGORITHM = "HS256";

/** Campos que a sessão carrega; `support` só no modo suporte (Feature-030). */
export interface SessionClaims {
  userId: number;
  email: string;
  role: string;
  typ?: typeof SESSION_TOKEN_TYPE;
  /** SEC-007: id do token, para revogar UMA sessão (logout). */
  jti?: string;
  iat?: number;
  exp?: number;
  support?: { tenantId: string; entryId: string; demo?: boolean };
}

/** Assina um token de sessão. `typ` é sempre o último campo: nenhum payload
 * de entrada consegue trocá-lo. */
export function signSessionJwt(
  payload: Omit<SessionClaims, "typ" | "jti" | "iat" | "exp">,
  expiresInSeconds: number,
  /** BUG-012: `iat` explícito (segundos). `exp` conta a partir dele. */
  issuedAtSeconds?: number,
): string {
  return jwt.sign(
    {
      ...payload,
      ...(issuedAtSeconds !== undefined ? { iat: issuedAtSeconds } : {}),
      typ: SESSION_TOKEN_TYPE,
    },
    getJwtSecret(),
    // SEC-007: `jti` único por token (revogação individual no logout).
    { algorithm: ALGORITHM, expiresIn: expiresInSeconds, jwtid: randomUUID() },
  );
}

/**
 * SEC-002 (Fase 2.1) — travas do ramo LEGADO, além do formato:
 *   - vida útil (`exp - iat`) de no máximo 10 dias, o TTL máximo que o
 *     LegisPro já emitiu para sessão (`STAY_LOGGED_IN_MAX_AGE`);
 *   - só aceito ANTES de `LEGACY_SESSION_SUNSET`. Depois dessa data o ramo
 *     fica inerte (quem ainda tiver sessão sem `typ` faz login de novo).
 * Histórico verificado (git, 4 commits com `jwt.sign`): só houve três tipos
 * de JWT com este segredo — sessão, sessão de suporte e o state do OAuth, que
 * SEMPRE teve `purpose` e NUNCA teve `email`. O state antigo não passa aqui.
 */
export const LEGACY_SESSION_MAX_LIFETIME_S = 60 * 60 * 24 * 10;
export const LEGACY_SESSION_SUNSET = Date.UTC(2026, 11, 20); // 20/12/2026

/** true só se o payload decodificado tem a forma de uma sessão válida. */
export function isSessionClaims(
  payload: unknown,
  now: number = Date.now(),
): payload is SessionClaims {
  if (!payload || typeof payload !== "object") return false;
  const c = payload as Record<string, unknown>;
  // Token de outra finalidade (state OAuth emitido antes da separação de
  // chaves, ou qualquer token futuro com `purpose`).
  if ("purpose" in c) return false;
  // `typ` ausente = sessão LEGADA (ver cabeçalho); presente, só "session".
  if (c.typ !== undefined && c.typ !== SESSION_TOKEN_TYPE) return false;
  if (typeof c.exp !== "number") return false;
  if (c.typ === undefined) {
    if (now >= LEGACY_SESSION_SUNSET) return false;
    if (typeof c.iat !== "number") return false;
    if (c.exp - c.iat > LEGACY_SESSION_MAX_LIFETIME_S) return false;
  }
  if (
    typeof c.userId !== "number" ||
    !Number.isInteger(c.userId) ||
    c.userId <= 0
  ) {
    return false;
  }
  if (typeof c.email !== "string" || typeof c.role !== "string") return false;
  if (c.jti !== undefined && typeof c.jti !== "string") return false;
  return true;
}

/**
 * Verifica assinatura, algoritmo, expiração e finalidade. `null` para
 * qualquer token inválido. JWT_SECRET ausente continua estourando (fora do
 * try), como antes — BUG-002 de auth.
 */
export function verifySessionJwt(
  token: string,
  now: number = Date.now(),
): SessionClaims | null {
  const secret = getJwtSecret();
  let decoded: unknown;
  try {
    decoded = jwt.verify(token, secret, {
      algorithms: [ALGORITHM],
      clockTimestamp: Math.floor(now / 1000),
    });
  } catch {
    return null;
  }
  return isSessionClaims(decoded, now) ? decoded : null;
}
