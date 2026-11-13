/**
 * PLATFORM_ADMIN — Fase 1.2D/1.2T. Allowlist explícita por id de usuário, fora
 * do banco (variável de ambiente), auditável por quem tem acesso ao deploy —
 * não uma coluna que qualquer TENANT_ADMIN possa alterar em si mesmo. Distinto
 * de `TenantMembership.role === "owner"` (que é "administra A CONTA DESTE
 * tenant", nunca acesso entre tenants). Fica num módulo sem dependências para
 * `auth.ts` e `tenant/context.ts` usarem sem ciclo.
 */
export function isPlatformAdmin(userId: number): boolean {
  const raw = process.env.PLATFORM_ADMIN_USER_IDS ?? "";
  const ids = raw
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isInteger(v) && v > 0);
  return ids.includes(userId);
}
