import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";

/**
 * Configurações do monitoramento jurídico: admin humano do escritório, com o
 * módulo de Processos no plano e, quando `requireSij`, o monitoramento no
 * plano (Feature-043: Plus/Premium ou extra no Basic). O `tenantId` devolvido
 * escopa TODA consulta das rotas que usam este helper.
 */
export async function monitoringAdminTenant(options: { requireSij: boolean }) {
  const user = await requireAdmin();
  const tenant = await resolveTenantContext(user);
  assertResourceEnabled(tenant.modules, "processes");
  if (options.requireSij) assertResourceEnabled(tenant.modules, SIJ_RESOURCE);
  return { user, tenant };
}
