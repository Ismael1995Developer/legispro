/**
 * Configuração server-only da API pública do SIJ — NÍVEL DA PLATAFORMA.
 *
 * Decisão do proprietário (2026-11-12): quem controla a integração é o master
 * (LeadForge Digital); o Legispro é só o SaaS. O token do SIJ é da PLATAFORMA e
 * vem de variável de ambiente do deploy (`SIJ_API_TOKEN`, URL base opcional em
 * `SIJ_BASE_URL`). Escritório cliente NÃO vê nem informa token: ele só cadastra a
 * OAB dos advogados, e é a OAB que atribui cada publicação ao escritório certo
 * (ver `sij/oab.ts`). Nunca importar de "use client".
 *
 * Os parâmetros `tenantId` ficam só para não quebrar os chamadores; a
 * configuração é a mesma para todos.
 */

const DEFAULT_BASE_URL = "https://sij.rudu.dev";

export interface SijConfig {
  token: string;
  baseUrl: string;
}

/** `null` quando o token da plataforma não está configurado — nunca lança. */
export function getPlatformSijConfig(): SijConfig | null {
  const token = (process.env.SIJ_API_TOKEN ?? "").trim();
  if (!token) return null;
  const baseUrl = (process.env.SIJ_BASE_URL ?? "").trim().replace(/\/+$/, "");
  return { token, baseUrl: baseUrl || DEFAULT_BASE_URL };
}

export async function getSijConfig(
  _tenantId?: string,
): Promise<SijConfig | null> {
  return getPlatformSijConfig();
}

export async function isSijConfigured(_tenantId?: string): Promise<boolean> {
  return getPlatformSijConfig() !== null;
}
