/**
 * A5.6 — escritório sem plano gravado (`Tenant.entitlements` nulo).
 *
 * Nulo NÃO deve significar acesso ilimitado. A política de regularização
 * trata esse escritório como "não regularizado": os dados e a consulta são
 * preservados, mas nada que AUMENTE consumo (usuário, processo ativo,
 * documento/armazenamento, OAB acima da inclusa) é aceito até a LeadForge
 * (ou o dono, pelo script de regularização) gravar um plano.
 *
 * Ativação: `LEGISPRO_LEGACY_ENTITLEMENTS=closed`. O padrão continua
 * `open` (comportamento anterior) até o impacto ser validado com o
 * diagnóstico `scripts/planos/diagnostico-legado.ts`, que lista os escritórios
 * afetados sem alterar nada. Ligar a política é decisão operacional do dono.
 */
export type LegacyEntitlementsPolicy = "open" | "closed";

export function legacyEntitlementsPolicy(
  env: Record<string, string | undefined> = process.env,
): LegacyEntitlementsPolicy {
  return env.LEGISPRO_LEGACY_ENTITLEMENTS?.trim().toLowerCase() === "closed"
    ? "closed"
    : "open";
}

export function legacyEntitlementsClosed(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return legacyEntitlementsPolicy(env) === "closed";
}

/** Escritório sem plano gravado (anterior à ponte). */
export function isUnregulated(raw: unknown): boolean {
  return raw === null || raw === undefined;
}
