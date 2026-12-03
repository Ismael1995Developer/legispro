/**
 * A5.6 — regularização dos escritórios antigos (sem plano gravado).
 *
 * `diagnoseLegacyTenants` só LÊ: lista quem seria afetado pela política
 * `LEGISPRO_LEGACY_ENTITLEMENTS=closed` e quanto cada um consome hoje, para o
 * dono validar o impacto ANTES de ligar a política.
 * `regularizeLegacyTenant` grava um plano informado pelo dono (nunca inventa
 * número) pela mesma rotina auditada da ponte.
 */
import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { applyBridgeEntitlements } from "./bridge-sync";
import {
  normalizeLimits,
  normalizeModuleList,
  type PlanLimits,
} from "./entitlements";
import { tenantLimitStatus, type LimitResource } from "./limits";

export interface LegacyTenantReport {
  tenantId: string;
  slug: string;
  status: string;
  /** Consumo atual por recurso: nada disso é apagado ou bloqueado para leitura. */
  used: Partial<Record<LimitResource, number>>;
}

export async function diagnoseLegacyTenants(
  db: PrismaClient = prisma,
): Promise<LegacyTenantReport[]> {
  const tenants = await db.tenant.findMany({
    where: { entitlements: { equals: Prisma.DbNull } },
    select: { id: true, slug: true, status: true },
    orderBy: { slug: "asc" },
  });
  const out: LegacyTenantReport[] = [];
  for (const tenant of tenants) {
    const rows = await tenantLimitStatus(tenant.id, db);
    out.push({
      tenantId: tenant.id,
      slug: tenant.slug,
      status: tenant.status,
      used: Object.fromEntries(rows.map((r) => [r.resource, r.used])),
    });
  }
  return out;
}

export type RegularizationPlan = { modules: unknown; limits?: unknown };

export type RegularizationResult =
  | { ok: true; outcome: "created" | "changed" | "unchanged" | "stale" }
  | { ok: false; reason: "NOT_FOUND" | "ALREADY_REGULATED" | "INVALID_PLAN" };

/**
 * Grava o plano de um escritório que ainda não tem plano. Recusa quem já foi
 * regularizado pela ponte (a LeadForge manda; o script não sobrescreve).
 */
export async function regularizeLegacyTenant(
  slug: string,
  plan: RegularizationPlan,
  db: PrismaClient = prisma,
): Promise<RegularizationResult> {
  const modules = normalizeModuleList(plan.modules);
  const limits: PlanLimits | null = normalizeLimits(plan.limits);
  if (!modules || !limits) return { ok: false, reason: "INVALID_PLAN" };
  const tenant = await db.tenant.findUnique({
    where: { slug },
    select: { id: true, entitlements: true },
  });
  if (!tenant) return { ok: false, reason: "NOT_FOUND" };
  if (tenant.entitlements !== null) {
    return { ok: false, reason: "ALREADY_REGULATED" };
  }
  const outcome = await db.$transaction((tx: Prisma.TransactionClient) =>
    applyBridgeEntitlements(tx, {
      tenantId: tenant.id,
      next: {
        modules: Array.from(new Set<string>(["essencial", ...modules])),
        limits,
      },
      syncedAt: null,
      source: "regularizacao",
    }),
  );
  return { ok: true, outcome };
}
