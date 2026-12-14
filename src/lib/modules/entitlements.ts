import { AuthError } from "@/lib/auth";
import { legacyEntitlementsClosed } from "./legacy-policy";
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
  if (raw === null || raw === undefined) {
    // Política de regularização ativa: sem plano gravado só vale a inclusa.
    return legacyEntitlementsClosed() ? DJEN_OABS_INCLUDED : DJEN_OABS_MAX;
  }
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
 * Monitoramento SIJ (docs/monitoramento-juridico/LEADFORGE-CONTRACT.md).
 * Quantidades vêm da LeadForge (`limits.sijOabs`, `limits.sijRetroMonths`);
 * sem valor enviado vale o mínimo combinado: 1 OAB incluída no plano com SIJ
 * e retroativo de 3 meses. Nada aqui cobra: só decide se cabe ou se precisa
 * de contratação adicional.
 */
export const SIJ_OABS_DEFAULT = 1;
export const SIJ_OABS_MAX = 50;
export const SIJ_RETRO_MONTHS_DEFAULT = 3;
export const SIJ_RETRO_MONTHS_MAX = 12;

export function sijPlanLimits(raw: unknown): {
  oabs: number;
  retroMonths: number;
} {
  const limits =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? ((raw as { limits?: unknown }).limits as
          Record<string, unknown> | undefined)
      : undefined;
  const pick = (key: string, min: number, max: number, fallback: number) => {
    const value = limits?.[key];
    return typeof value === "number" &&
      Number.isInteger(value) &&
      value >= min &&
      value <= max
      ? value
      : fallback;
  };
  return {
    oabs: pick("sijOabs", 0, SIJ_OABS_MAX, SIJ_OABS_DEFAULT),
    retroMonths: pick(
      "sijRetroMonths",
      1,
      SIJ_RETRO_MONTHS_MAX,
      SIJ_RETRO_MONTHS_DEFAULT,
    ),
  };
}

/**
 * Recursos avulsos do contrato (`entitlements.features`), fora da lista de
 * módulos de propósito: escritório sem plano gravado (`null`) recebe TODOS os
 * módulos, e um recurso avulso precisa nascer desligado para ele também.
 * - `ai_connect`: cadastro e ativação de agentes de IA
 *   (docs/legispro/AGENTES-IA.md).
 */
export const FEATURE_KEYS = ["ai_connect"] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

function isFeatureKey(value: unknown): value is FeatureKey {
  return (
    typeof value === "string" &&
    (FEATURE_KEYS as readonly string[]).includes(value)
  );
}

/** O recurso foi contratado? Nulo, ausente ou malformado = não. */
export function hasFeature(raw: unknown, feature: FeatureKey): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const features = (raw as { features?: unknown }).features;
  return Array.isArray(features) && features.includes(feature);
}

/**
 * Recursos avulsos enviados pela ponte. Ausente = `[]` (tudo desligado, como
 * a ponte antiga). Valor desconhecido = inválido (`null`).
 */
export function normalizeFeatures(input: unknown): FeatureKey[] | null {
  if (input === undefined) return [];
  if (!Array.isArray(input) || !input.every(isFeatureKey)) return null;
  return Array.from(new Set(input)).sort();
}

/**
 * Quantos agentes de IA o escritório pode manter (`limits.aiAgents`). Cota
 * própria: não usa vaga de usuário. Só vale número inteiro gravado; nulo,
 * ausente ou malformado = 0, inclusive no escritório sem plano gravado.
 */
export function aiAgentLimit(raw: unknown): number {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return 0;
  const limits = (raw as { limits?: unknown }).limits;
  if (!limits || typeof limits !== "object" || Array.isArray(limits)) return 0;
  const value = (limits as { aiAgents?: unknown }).aiAgents;
  return isQuota(value) ? value : 0;
}

export interface PlanLimits {
  sijOabs?: number;
  sijRetroMonths?: number;
  djenOabs?: number;
  users?: number;
  storageGb?: number;
  activeProcesses?: number;
  aiAgents?: number;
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
  if (raw === null || raw === undefined) {
    // Escritório sem plano gravado: só fica sem teto enquanto a política de
    // regularização não estiver ativa (ver `legacy-policy.ts`).
    return legacyEntitlementsClosed() ? 0 : null;
  }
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
    if (key === "sijOabs" || key === "sijRetroMonths") {
      const max = key === "sijOabs" ? SIJ_OABS_MAX : SIJ_RETRO_MONTHS_MAX;
      const min = key === "sijOabs" ? 0 : 1;
      if (
        typeof value !== "number" ||
        !Number.isInteger(value) ||
        value < min ||
        value > max
      ) {
        return null;
      }
      out[key] = value;
      continue;
    }
    if (key === "aiAgents" && isQuota(value)) {
      out.aiAgents = value;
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
