/**
 * Escopos que o gerador de documentos precisa para LER os dados do cliente
 * e do processo — as mesmas permissões das telas de cliente e de processo.
 * Quem não pode abrir o cliente não consegue gerar documento com os dados
 * dele (403 da própria permissão).
 */
import { requireTenantPermission } from "@/lib/tenant/context";
import type { ScopeGrant } from "./variable-sources";

export async function documentScopeGrants(needs: {
  client: boolean;
  process: boolean;
}): Promise<{
  clients: ScopeGrant | null;
  processes: ScopeGrant | null;
}> {
  const clients = needs.client
    ? await requireTenantPermission("clients", "VIEW")
    : null;
  const processes = needs.process
    ? await requireTenantPermission("processes", "VIEW")
    : null;
  return {
    clients: clients
      ? { scope: clients.scope, scopeCtx: clients.scopeCtx }
      : null,
    processes: processes
      ? { scope: processes.scope, scopeCtx: processes.scopeCtx }
      : null,
  };
}
