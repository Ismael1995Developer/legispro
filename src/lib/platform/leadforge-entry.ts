/**
 * Endereço de "Entrar com LeadForge" (Feature-033.D2). A base vem de
 * `LEADFORGE_BRIDGE_URL` (a mesma da ponte), só https (ou http em loopback).
 * Fica fora do `route.ts` porque o Next.js só aceita exports de rota ali.
 */

/** Origem segura da LeadForge com o caminho de entrada, ou `null`. */
export function leadforgeEntryUrl(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = env.LEADFORGE_BRIDGE_URL?.trim().replace(/\/+$/, "");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const loopback =
      url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) {
      return null;
    }
    return `${url.origin}/api/saas/legispro/entrar`;
  } catch {
    return null;
  }
}
