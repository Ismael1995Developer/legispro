import { AuthError } from "@/lib/auth";
import {
  MODULE_KEYS,
  MODULE_LABELS,
  isModuleKey,
  moduleForResource,
  type ModuleKey,
} from "./catalog";

/**
 * Direito aos módulos de um tenant. `Tenant.entitlements` é JSON
 * `{ "modules": ["essencial", ...] }` gravado pela ponte com o LeadForge
 * (assinatura `erp_juridico`). `null`/ausente = tenant antigo, sem plano
 * registrado: todos os módulos (compatível com os dados já gravados).
 * Um JSON presente mas malformado NÃO libera tudo: falha fechada, só o
 * módulo essencial.
 */
export type TenantModules = ReadonlySet<ModuleKey> | null;

export function parseEntitlements(raw: unknown): TenantModules {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return new Set<ModuleKey>(["essencial"]);
  }
  const modules = (raw as { modules?: unknown }).modules;
  if (!Array.isArray(modules)) return new Set<ModuleKey>(["essencial"]);
  const valid = modules.filter(isModuleKey);
  // Essencial é a base: sem ele nada do painel funciona.
  return new Set<ModuleKey>(["essencial", ...valid]);
}

export function isResourceEnabled(
  modules: TenantModules,
  resource: string,
): boolean {
  if (modules === null) return true;
  const key = moduleForResource(resource);
  if (!key) return true;
  return modules.has(key);
}

export function enabledModuleKeys(modules: TenantModules): ModuleKey[] {
  return modules === null
    ? [...MODULE_KEYS]
    : MODULE_KEYS.filter((k) => modules.has(k));
}

/** Lança 403 quando o plano do tenant não inclui o módulo do recurso. */
export function assertResourceEnabled(
  modules: TenantModules,
  resource: string,
): void {
  if (isResourceEnabled(modules, resource)) return;
  const key = moduleForResource(resource);
  const label = key ? MODULE_LABELS[key] : resource;
  throw new AuthError(
    `O módulo "${label}" não está incluído no seu plano.`,
    403,
  );
}

/** Valida o corpo da ponte com o LeadForge: lista de módulos conhecidos. */
export function normalizeModuleList(input: unknown): ModuleKey[] | null {
  if (!Array.isArray(input)) return null;
  if (!input.every(isModuleKey)) return null;
  return Array.from(new Set(input)) as ModuleKey[];
}
