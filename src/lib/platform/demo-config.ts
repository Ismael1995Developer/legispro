/**
 * Escritório de DEMONSTRAÇÃO para afiliados da LeadForge (Feature-047.5).
 *
 * Sem dependências (só lê o ambiente): `auth.ts`, `tenant/context.ts` e a rota
 * de entrada usam daqui sem puxar o provisionamento.
 *
 * - `LEGISPRO_DEMO_TENANT_SLUG`: o escritório de demonstração. Sem ela, a
 *   entrada de demonstração fica desligada.
 * - Uma conta só, compartilhada: o visitante da demonstração, com e-mail
 *   `.invalid` (nenhum e-mail chega a ele, nem o de "esqueci a senha") e senha
 *   aleatória que ninguém conhece. Só entra pelo token assinado da LeadForge,
 *   numa sessão somente leitura.
 */
const SLUG_RE = /^[a-z0-9-]{2,80}$/;

export function demoTenantSlug(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  const slug = env.LEGISPRO_DEMO_TENANT_SLUG?.trim().toLowerCase();
  return slug && SLUG_RE.test(slug) ? slug : null;
}

/** E-mail do visitante da demonstração daquele escritório. */
export function demoViewerEmail(slug: string): string {
  return `visitante@${slug}.demo.invalid`;
}
