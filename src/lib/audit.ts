import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type AuditClient = PrismaClient | Prisma.TransactionClient;

export interface AuditInput {
  actorId?: number | null;
  action: string;
  entityType: string;
  entityId: string | number;
  changes?: Prisma.InputJsonValue;
}

/** Registra alterações críticas sem guardar segredos ou snapshots completos. */
export async function recordAudit(
  input: AuditInput,
  client: AuditClient = prisma,
): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: String(input.entityId),
      changes: input.changes,
    },
  });
}
