import { timingSafeEqual } from "node:crypto";

/**
 * Autenticação de máquina da ponte LeadForge → Legispro. O segredo vem de
 * `LEGISPRO_PLATFORM_SECRET`; sem ele a rota fica desativada (503). A
 * comparação é em tempo constante.
 */
export function platformSecretConfigured(): string | null {
  const secret = process.env.LEGISPRO_PLATFORM_SECRET?.trim();
  return secret ? secret : null;
}

export function isValidPlatformSecret(
  provided: string | null,
  expected: string,
): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
