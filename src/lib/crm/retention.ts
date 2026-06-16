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

export async function purgeOldLeads(
  retentionDays = DEFAULT_RETENTION_DAYS,
): Promise<PurgeResult> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  const result = await prisma.lead.deleteMany({
    where: {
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
