/**
 * Retenção de dados do CRM (LGPD).
 *
 * Expurga leads NÃO convertidos cujo último acesso é mais antigo que o período
 * de retenção. Leads convertidos (com agendamento) são preservados como
 * histórico legítimo. Eventos e anotações caem junto via onDelete: Cascade.
 */

import { prisma } from "@/lib/prisma";

export const DEFAULT_RETENTION_DAYS = 180;

export interface PurgeResult {
  deleted: number;
  cutoff: string;
  retentionDays: number;
}

/**
 * Fase 1.2F (AUD-6) — `tenantId` obrigatório: `Lead` é TENANT DIRETO. Sem
 * isso, o expurgo de UM tenant apagava leads antigos de TODOS os tenants —
 * uma cron sem sessão rodando `deleteMany` global sobre dado tenant-aware.
 */
export async function purgeOldLeads(
  tenantId: string,
  retentionDays = DEFAULT_RETENTION_DAYS,
): Promise<PurgeResult> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  const result = await prisma.lead.deleteMany({
    where: {
      tenantId,
      lastSeenAt: { lt: cutoff },
      convertedBookingId: null,
      status: { notIn: ["GANHO", "QUALIFICADO"] },
    },
  });

  return {
    deleted: result.count,
    cutoff: cutoff.toISOString(),
    retentionDays,
  };
}

/** Roda o expurgo em TODOS os tenants ativos, um a um — mesmo padrão do cron `agenda-reminders` (MT-3). */
export async function purgeOldLeadsAllTenants(
  retentionDays = DEFAULT_RETENTION_DAYS,
): Promise<PurgeResult & { tenants: number }> {
  const tenants = await prisma.tenant.findMany({
    where: { status: "ACTIVE" },
    select: { id: true },
  });

  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  let deleted = 0;
  for (const tenant of tenants) {
    const result = await purgeOldLeads(tenant.id, retentionDays);
    deleted += result.deleted;
  }

  return {
    deleted,
    cutoff: cutoff.toISOString(),
    retentionDays,
    tenants: tenants.length,
  };
}
