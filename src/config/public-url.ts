export const PRODUCTION_PUBLIC_URL = "https://legispro.leadforgedigital.com.br";
export const DEV_PUBLIC_URL = "http://localhost:3000";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1"]);

/** Hosts que nunca podem ir para canonical, sitemap ou e-mail em produção. */
export function isLoopbackPublicUrl(value: string): boolean {
  try {
    return LOOPBACK_HOSTS.has(new URL(value).hostname);
  } catch {
    return false;
  }
}

function normalizePublicUrl(value: string | undefined): string | null {
  const url = value?.trim().replace(/\/$/, "") ?? "";
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
  } catch {
    return null;
  }
  return url;
}

/**
 * URL pública do LegisPro.
 *
 * Ordem: APP_URL / SITE_URL (runtime no servidor) e depois
 * NEXT_PUBLIC_SITE_URL (gravada no build). Em produção, localhost e
 * 127.0.0.1 são ignorados — o fallback é o domínio do produto, nunca o
 * de um tenant.
 */
export function resolvePublicUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const candidates = [env.APP_URL, env.SITE_URL, env.NEXT_PUBLIC_SITE_URL];
  const production = env.NODE_ENV === "production";
  for (const candidate of candidates) {
    const url = normalizePublicUrl(candidate);
    if (!url) continue;
    if (production && isLoopbackPublicUrl(url)) continue;
    return url;
  }
  return production ? PRODUCTION_PUBLIC_URL : DEV_PUBLIC_URL;
}
