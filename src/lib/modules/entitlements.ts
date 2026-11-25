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
 * `Tenant.entitlements`. Escritório sem JSON (`null`) fica no teto legado.
 * Plano gravado sem número válido fica na inclusa (1), nunca no teto de 5.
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

export interface PlanLimits {
  djenOabs?: number;
  users?: number;
  storageGb?: number;
  activeProcesses?: number;
}

const QUOTA_KEYS = ["users", "storageGb", "activeProcesses"] as const;
export type PlanQuotaKey = (typeof QUOTA_KEYS)[number];

const QUOTA_MAX = 1_000_000;

function isQuota(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= QUOTA_MAX
  );
}

/**
 * Cota numérica do JSON da ponte.
 * - `null`: escritório antigo, sem plano gravado (a chamada segue no legado).
 * - número: teto enviado pela ponte.
 * - `0`: a ponte já gravou `modules` e a cota não veio, ou veio inválida.
 *   Ausência não vira ilimitado.
 */
export function planQuota(raw: unknown, key: PlanQuotaKey): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return 0;
  const body = raw as { modules?: unknown; limits?: unknown };
  const limits =
    body.limits &&
    typeof body.limits === "object" &&
    !Array.isArray(body.limits)
      ? (body.limits as Record<string, unknown>)
      : undefined;
  const value = limits?.[key];
  if (isQuota(value)) return value;
  return Array.isArray(body.modules) ? 0 : 0;
}

/** `limit === null` é o legado (sem plano). Com número, `used + incoming` não passa do teto. */
export function withinQuota(
  limit: number | null,
  used: number,
  incoming = 1,
): boolean {
  if (limit === null) return true;
  if (!Number.isFinite(used) || used < 0) return false;
  return used + incoming <= limit;
}

/**
 * Limites enviados pela ponte. Ausente = `{}` (só módulos).
 * Campo desconhecido ou valor fora da faixa = inválido (`null`).
 */
export function normalizeLimits(input: unknown): PlanLimits | null {
  if (input === undefined) return {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const out: PlanLimits = {};
  for (const [key, value] of Object.entries(input)) {
    if (key === "djenOabs") {
      if (
        typeof value !== "number" ||
        !Number.isInteger(value) ||
        value < DJEN_OABS_INCLUDED ||
        value > DJEN_OABS_MAX
      ) {
        return null;
      }
      out.djenOabs = value;
      continue;
    }
    if ((QUOTA_KEYS as readonly string[]).includes(key) && isQuota(value)) {
      out[key as PlanQuotaKey] = value;
      continue;
    }
    return null;
  }
  return out;
}

/** Valida o corpo da ponte com o LeadForge: lista de módulos conhecidos. */
export function normalizeModuleList(input: unknown): ModuleKey[] | null {
  if (!Array.isArray(input)) return null;
  if (!input.every(isModuleKey)) return null;
  return Array.from(new Set(input)) as ModuleKey[];
}
