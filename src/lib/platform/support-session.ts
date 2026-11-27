/**
 * Leitura do claim de SUPORTE da sessão (Feature-030), sem depender de
 * `auth.ts` — `tenant/context.ts` e `auth.ts` usam daqui sem ciclo. O claim só
 * existe em token assinado (JWT da sessão); nunca vem de cookie solto, header
 * ou corpo. Fora de uma requisição (ou com token inválido) não há suporte: o
 * caminho normal segue, o que não concede nada.
 */
import { cookies } from "next/headers";
import { verifySessionJwt } from "@/lib/auth/session-token";

export const SESSION_COOKIE = "blog_session";

export interface SupportClaim {
  tenantId: string;
  entryId: string;
  /** Feature-047.5: só muda a faixa da tela. Quem decide é `SupportEntry.kind`. */
  demo?: boolean;
}

export async function readSupportClaim(): Promise<SupportClaim | null> {
  let token: string | undefined;
  try {
    token = (await cookies()).get(SESSION_COOKIE)?.value;
  } catch {
    return null;
  }
  if (!token) return null;
  // SEC-002: mesma verificação da sessão (algoritmo, expiração e finalidade);
  // um token de outra finalidade nunca carrega claim de suporte.
  let payload: ReturnType<typeof verifySessionJwt>;
  try {
    payload = verifySessionJwt(token);
  } catch {
    return null;
  }
  const s = payload?.support;
  return s && typeof s.tenantId === "string" && typeof s.entryId === "string"
    ? { tenantId: s.tenantId, entryId: s.entryId, demo: s.demo === true }
    : null;
}
