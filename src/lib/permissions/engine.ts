/**
 * Motor de autorização — puro, sem acesso a banco (testável sem mock de
 * Prisma). Recebe os grants já buscados (`./repository.ts` busca) e resolve
 * a permissão efetiva.
 *
 * Precedência (Épico 26): DENY explícito > ALLOW individual > Role/Template
 * > default deny. Como `UserPermissionOverride` tem `@@unique([userId,
 * permissionId])`, um usuário nunca tem ALLOW e DENY para a mesma permissão
 * ao mesmo tempo — a precedência fica simples: override (se existir) sempre
 * vence o template; sem override, vale o template; sem nenhum dos dois,
 * nega (nunca um "true" implícito).
 */

import { permissionKey, type PermissionScope } from "./catalog";

export interface RawRoleGrant {
  resource: string;
  action: string;
  scope: string;
}

export interface RawOverride {
  resource: string;
  action: string;
  effect: "ALLOW" | "DENY";
  scope: string | null;
}

export interface EffectiveGrant {
  scope: PermissionScope;
  /** true quando veio de UserPermissionOverride, não do template do cargo —
   * alimenta o indicador "+ permissões personalizadas" (Épico 29). */
  isOverride: boolean;
}

export type EffectivePermissionSet = Map<string, EffectiveGrant>;

/** Monta o conjunto efetivo de permissões: template do cargo + overrides
 * individuais por cima. Nunca lança — entrada vazia = nenhuma permissão. */
export function computeEffectivePermissions(
  roleGrants: RawRoleGrant[],
  overrides: RawOverride[],
): EffectivePermissionSet {
  const result: EffectivePermissionSet = new Map();

  for (const grant of roleGrants) {
    result.set(permissionKey(grant.resource, grant.action), {
      scope: grant.scope as PermissionScope,
      isOverride: false,
    });
  }

  for (const override of overrides) {
    const key = permissionKey(override.resource, override.action);
    if (override.effect === "DENY") {
      result.delete(key);
    } else {
      result.set(key, {
        scope: (override.scope as PermissionScope | null) ?? "ALL",
        isOverride: true,
      });
    }
  }

  return result;
}

/** Consulta uma permissão específica — `null` quando negado (ausência =
 * negar, Épico 26). */
export function can(
  permissions: EffectivePermissionSet,
  resource: string,
  action: string,
): EffectiveGrant | null {
  return permissions.get(permissionKey(resource, action)) ?? null;
}

/** true se o conjunto tem QUALQUER permissão que não seja sobre `excludeResources`
 * — usado para "é um membro da equipe interna" sem enumerar recurso por
 * recurso (ver requireStaff em auth.ts). */
export function hasAnyPermissionExcept(
  permissions: EffectivePermissionSet,
  excludeResources: string[],
): boolean {
  for (const key of permissions.keys()) {
    const resource = key.split(":")[0];
    if (!excludeResources.includes(resource)) return true;
  }
  return false;
}

/** true se o usuário possui QUALQUER override individual — alimenta o
 * indicador "+ permissões personalizadas" (Épico 29). */
export function hasCustomizations(
  permissions: EffectivePermissionSet,
): boolean {
  for (const grant of permissions.values()) {
    if (grant.isOverride) return true;
  }
  return false;
}
