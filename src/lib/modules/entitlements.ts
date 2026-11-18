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

/**
 * Feature-042: OABs do DJEN. Todo plano inclui 1; cada extra pago soma +1; o
 * teto é 5 por escritório (decisão do dono, 2026-11-17).
 */
export const DJEN_OABS_INCLUDED = 1;
export const DJEN_OABS_MAX = 5;

/**
 * Quantas OABs o escritório pode monitorar no DJEN, a partir do JSON
 * `Tenant.entitlements`. Tenant sem plano (`null`, base antiga) fica com o
 * teto; plano sem o limite gravado (ponte antiga) fica com a inclusa. Valor
 * fora da faixa é aparado, nunca confiado.
 */
export function djenOabLimit(raw: unknown): number {
  if (raw === null || raw === undefined) return DJEN_OABS_MAX;
  const limits =
    typeof raw === "object" && !Array.isArray(raw)
      ? (raw as { limits?: unknown }).limits
      : undefined;
  const value =
    limits && typeof limits === "object" && !Array.isArray(limits)
      ? (limits as { djenOabs?: unknown }).djenOabs
      : undefined;
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return DJEN_OABS_INCLUDED;
  }
  return Math.min(DJEN_OABS_MAX, Math.max(DJEN_OABS_INCLUDED, value));
}

/**
 * Limites enviados pela ponte (Feature-042). Ausente = `{}` (só módulos).
 * Campo desconhecido ou valor fora de 1..5 = inválido (`null`).
 */
export function normalizeLimits(input: unknown): { djenOabs?: number } | null {
  if (input === undefined) return {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const out: { djenOabs?: number } = {};
  for (const [key, value] of Object.entries(input)) {
    if (key !== "djenOabs") return null;
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < DJEN_OABS_INCLUDED ||
      value > DJEN_OABS_MAX
    ) {
      return null;
    }
    out.djenOabs = value;
  }
  return out;
}

/** Valida o corpo da ponte com o LeadForge: lista de módulos conhecidos. */
export function normalizeModuleList(input: unknown): ModuleKey[] | null {
  if (!Array.isArray(input)) return null;
  if (!input.every(isModuleKey)) return null;
  return Array.from(new Set(input)) as ModuleKey[];
}
