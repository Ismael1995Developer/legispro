import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { planQuota, withinQuota, type PlanQuotaKey } from "./entitlements";

/** Estouro de cota do plano pago. A borda HTTP responde 403. */
export class QuotaError extends Error {
  status = 403;
  constructor(message: string) {
    super(message);
    this.name = "QuotaError";
  }
}

type EntitlementRow = { entitlements: unknown } | null;

type EntitlementsLookup = {
  findUnique: (args: {
    where: { id: string };
    select: { entitlements: true };
  }) => Promise<EntitlementRow>;
};

async function storedQuota(
  tenantId: string,
  key: PlanQuotaKey,
  db: { tenant: EntitlementsLookup } = prisma,
): Promise<number | null> {
  const tenant = (await db.tenant.findUnique({
    where: { id: tenantId },
    select: { entitlements: true },
  })) as EntitlementRow;
  return planQuota(tenant?.entitlements ?? null, key);
}

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * BUG-002 — trava da cota de um recurso de UM escritório, presa à transação
 * (`pg_advisory_xact_lock`, liberada no commit/rollback). Quem conta e quem
 * insere precisam estar na MESMA transação, depois desta trava: assim duas
 * requisições simultâneas não veem a mesma contagem antiga.
 */
export async function lockTenantQuota(
  tx: Prisma.TransactionClient,
  tenantId: string,
  key: PlanQuotaKey,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`legispro:quota:${key}`}), hashtext(${tenantId}))`;
}

/** Roda `fn` com a trava da cota: abre a transação, ou usa a do chamador. */
export async function withQuotaLock<T>(
  db: Db,
  tenantId: string,
  key: PlanQuotaKey,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const run = async (tx: Prisma.TransactionClient) => {
    await lockTenantQuota(tx, tenantId, key);
    return fn(tx);
  };
  return "$transaction" in db
    ? (db as PrismaClient).$transaction(run)
    : run(db as Prisma.TransactionClient);
}

/** Status de usuário que NÃO ocupa vaga (BUG-002): desativado libera. */
export const SEAT_FREE_USER_STATUSES = ["INACTIVE"];

/**
 * Recusa o membro novo quando as vagas já estão ocupadas (`limits.users`).
 * Ocupa vaga o vínculo ativo de usuário que não está desativado — antes
 * contava também quem foi desativado, que nunca liberava a vaga.
 * Chamar com `db` = transação já travada (`lockTenantQuota`) para valer sob
 * concorrência; sem ela é só uma checagem antecipada.
 */
export async function assertUserSeat(
  tenantId: string,
  db: Db = prisma,
): Promise<void> {
  const limit = await storedQuota(tenantId, "users", db);
  if (limit === null) return;
  const used = await db.tenantMembership.count({
    where: {
      tenantId,
      active: true,
      user: { status: { notIn: SEAT_FREE_USER_STATUSES } },
    },
  });
  if (!withinQuota(limit, used)) {
    throw new QuotaError(
      "O plano não inclui mais usuários. Contrate um usuário adicional para continuar.",
    );
  }
}

/** Status de processo que não ocupa cota de processos ativos. */
export const INACTIVE_PROCESS = ["arquivado", "finalizado"];

type ProcessQuotaDb = {
  tenant: EntitlementsLookup;
  process: {
    count: (args: {
      where: { tenantId: string; status: { notIn: string[] } };
    }) => Promise<number>;
  };
};

/** Recusa processo novo quando os ativos já ocupam `limits.activeProcesses`. */
export async function assertActiveProcessSlot(
  db: ProcessQuotaDb,
  tenantId: string,
): Promise<void> {
  const limit = await storedQuota(tenantId, "activeProcesses", db);
  if (limit === null) return;
  const used = (await db.process.count({
    where: { tenantId, status: { notIn: INACTIVE_PROCESS } },
  })) as number;
  if (!withinQuota(limit, used)) {
    throw new QuotaError(
      "O plano não inclui mais processos ativos. Contrate monitoramento adicional para continuar.",
    );
  }
}

/**
 * Bytes já gravados em modelos e documentos do escritório. A cota `storageGb`
 * da ponte é o teto; o que não foi calculado não entra como ilimitado.
 */
export async function usedStorageBytes(tenantId: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ bytes: bigint | number }[]>`
    SELECT (
      COALESCE((
        SELECT SUM(octet_length("content"))
        FROM "DocumentTemplate"
        WHERE "tenantId" = ${tenantId}
      ), 0)
      + COALESCE((
        SELECT SUM(octet_length(d."content"))
        FROM "GeneratedDocument" d
        LEFT JOIN "Client" c ON c."id" = d."clientId"
        LEFT JOIN "Process" p ON p."id" = d."processId"
        WHERE c."tenantId" = ${tenantId} OR p."tenantId" = ${tenantId}
      ), 0)
    ) AS bytes
  `;
  const bytes = rows[0]?.bytes ?? 0;
  return typeof bytes === "bigint" ? Number(bytes) : bytes;
}

/** Recusa a gravação quando `extraBytes` estoura `limits.storageGb`. */
export async function assertStorageRoom(
  tenantId: string,
  extraBytes: number,
): Promise<void> {
  const incoming = Math.floor(extraBytes);
  if (incoming <= 0) return;
  const limitGb = await storedQuota(tenantId, "storageGb");
  if (limitGb === null) return;
  const cap = limitGb * 1024 * 1024 * 1024;
  const used = await usedStorageBytes(tenantId);
  if (!withinQuota(cap, used, incoming)) {
    throw new QuotaError(
      "O armazenamento do plano está esgotado. Contrate espaço adicional para continuar.",
    );
  }
}

/** Bytes UTF-8 de um texto que vai para o banco. */
export function utf8Bytes(text: string): number {
  return Buffer.byteLength(text, "utf8");
}
