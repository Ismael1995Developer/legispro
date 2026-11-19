/**
 * Leitura do claim de SUPORTE da sessão (Feature-030), sem depender de
 * `auth.ts` — `tenant/context.ts` e `auth.ts` usam daqui sem ciclo. O claim só
 * existe em token assinado (JWT da sessão); nunca vem de cookie solto, header
 * ou corpo. Fora de uma requisição (ou com token inválido) não há suporte: o
 * caminho normal segue, o que não concede nada.
 */
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import { getJwtSecret } from "@/lib/jwt-secret";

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
  try {
    const payload = jwt.verify(token, getJwtSecret()) as {
      support?: SupportClaim;
    };
    const s = payload.support;
    return s && typeof s.tenantId === "string" && typeof s.entryId === "string"
      ? { tenantId: s.tenantId, entryId: s.entryId, demo: s.demo === true }
      : null;
  } catch {
    return null;
  }
}
