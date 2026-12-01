/**
 * A5.1A — escopo nas exportações. Antes bastava ser da equipe para exportar
 * a base inteira do escritório, mesmo com escopo "só o próprio". Agora a
 * exportação por módulo devolve só o que a pessoa pode VER, e a exportação
 * completa exige ver tudo.
 */
import type { PermissionScope } from "@/lib/permissions/catalog";
import { can } from "@/lib/permissions/engine";
import { getEffectivePermissions } from "@/lib/permissions/repository";
import {
  agreementScopeWhere,
  clientScopeWhere,
  processScopeWhere,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import type { EntityKind } from "./types";

/** Roda a busca de ids com o filtro de escopo do tipo de registro. */
export function exportScopeFor<T>(
  entity: EntityKind,
  scope: PermissionScope,
  ctx: ScopeContext,
  run: (scopeWhere: unknown) => Promise<T>,
): Promise<T> {
  const where =
    entity === "Client"
      ? clientScopeWhere(scope, ctx)
      : entity === "Process"
        ? processScopeWhere(scope, ctx)
        : agreementScopeWhere(scope, ctx);
  return run(where);
}

/** Administrador, ou `VIEW` com escopo ALL em clientes, processos e acordos. */
export async function seesWholeBase(user: {
  id: number;
  role: string;
}): Promise<boolean> {
  if (user.role === "ADMIN") return true;
  const perms = await getEffectivePermissions(user.id);
  return (["clients", "processes", "agreements"] as const).every(
    (resource) => can(perms, resource, "VIEW")?.scope === "ALL",
  );
}
