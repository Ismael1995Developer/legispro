/**
 * Endereço de "Entrar com LeadForge" (Feature-033.D2). A base vem de
 * `LEADFORGE_BRIDGE_URL` (a mesma da ponte), só https (ou http em loopback).
 * Fica fora do `route.ts` porque o Next.js só aceita exports de rota ali.
 */

type Env = Record<string, string | undefined>;

/**
 * Feature-076.8: provedores que a tela de login oferece pela LeadForge (só o
 * titular do escritório entra assim). Primeira versão: só o Google. A
 * Microsoft não está na lista: não aparece nem passa adiante.
 */
export const LEADFORGE_SOCIAL_VIAS = ["google"] as const;
export type LeadforgeSocialVia = (typeof LEADFORGE_SOCIAL_VIAS)[number];

/**
 * Provedores mostrados no login. Vazio com `SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED`
 * diferente de `true` (padrão: desligado) ou sem `LEADFORGE_BRIDGE_URL`
 * válida. Ligar aqui só depois de o Google estar ligado na LeadForge: lá,
 * um provedor desligado é ignorado e abre o login normal.
 */
export function leadforgeSocialVias(
  env: Env = process.env,
): LeadforgeSocialVia[] {
  if (env.SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED?.trim() !== "true") return [];
  if (!leadforgeBaseUrl(env)) return [];
  return [...LEADFORGE_SOCIAL_VIAS];
}

/**
 * Origem segura da LeadForge com o caminho de entrada, ou `null`. Com `via`
 * de um provedor oferecido (076.8), ele vai junto; qualquer outro valor é
 * ignorado.
 */
export function leadforgeEntryUrl(
  env: Env = process.env,
  via?: string | null,
): string | null {
  const base = leadforgeBaseUrl(env);
  if (!base) return null;
  const entry = `${base}/api/saas/legispro/entrar`;
  const offered = leadforgeSocialVias(env) as string[];
  return via && offered.includes(via)
    ? `${entry}?via=${encodeURIComponent(via)}`
    : entry;
}

function leadforgeBaseUrl(env: Env): string | null {
  const raw = env.LEADFORGE_BRIDGE_URL?.trim().replace(/\/+$/, "");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const loopback =
      url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}
