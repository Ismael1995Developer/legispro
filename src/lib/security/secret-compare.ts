import { timingSafeEqual } from "node:crypto";

/**
 * Compara um segredo recebido (cabeçalho) com o esperado em TEMPO CONSTANTE.
 * `!==` entre strings encerra no primeiro byte diferente, e o tempo de resposta
 * deixa descobrir o segredo byte a byte. Segredo ausente nunca confere.
 *
 * Usado pelas rotas de cron (`x-cron-secret`). A ponte da LeadForge tem a
 * mesma regra em `lib/modules/platform-secret.ts`.
 */
export function safeEqualSecret(
  received: string | null | undefined,
  expected: string,
): boolean {
  if (!received || !expected) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
