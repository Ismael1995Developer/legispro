/**
 * Escopo de escritório das contagens do Dashboard. No Legispro é SEMPRE
 * estrito: registro com `tenantId` nulo não pertence a nenhum escritório e
 * nunca aparece (falha fechada). A versão original da Karine (instância de um
 * único escritório) tratava o nulo como "do escritório" — num SaaS
 * multi-tenant isso vazaria o registro para todos os tenants.
 */
export function tenantOrLegacy(tenantId: string): { tenantId: string } {
  return { tenantId };
}
