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

/**
 * A5.1B — exportação completa: administrador, ou quem tem a permissão de
 * Importação/Exportação (`data_import_export:EXPORT`) E `VIEW` + `EXPORT`
 * com escopo ALL em clientes, processos e acordos.
 */
export async function seesWholeBase(user: {
  id: number;
  role: string;
}): Promise<boolean> {
  if (user.role === "ADMIN") return true;
  const perms = await getEffectivePermissions(user.id);
  return (
    Boolean(can(perms, "data_import_export", "EXPORT")) &&
    (["clients", "processes", "agreements"] as const).every(
      (resource) =>
        can(perms, resource, "VIEW")?.scope === "ALL" &&
        can(perms, resource, "EXPORT")?.scope === "ALL",
    )
  );
}

/** Escopo de `EXPORT` do recurso (ADMIN = ALL); `null` = sem permissão. */
export async function exportGrant(
  user: { id: number; role: string },
  resource: string,
): Promise<PermissionScope | null> {
  if (user.role === "ADMIN") return "ALL";
  return (
    can(await getEffectivePermissions(user.id), resource, "EXPORT")?.scope ??
    null
  );
}

/**
 * Filtros guardados no histórico de exportação SEM conteúdo sensível: o
 * texto da busca (pode ser nome ou CPF) e a lista de ids não vão; ficam só
 * quais filtros foram usados e quantos ids.
 */
export function auditableFilters(filters: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === "") continue;
    if (key === "q") out.q = "[informado]";
    else if (key === "ids" && Array.isArray(value)) out.idsCount = value.length;
    else if (key === "columns" && Array.isArray(value))
      out.columns = value.length;
    else if (typeof value === "number" || typeof value === "boolean")
      out[key] = value;
    else if (typeof value === "string" && value.length <= 40) out[key] = value;
    else out[key] = "[informado]";
  }
  return out;
}
