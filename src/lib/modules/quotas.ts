import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HUMAN_ONLY, AGENT_KIND } from "@/lib/permissions/agent-policy";
import {
  aiAgentLimit,
  planQuota,
  withinQuota,
  type PlanQuotaKey,
} from "./entitlements";
import { limitReachedMessage, type LimitResource } from "./limit-messages";

/**
 * Estouro de cota do plano pago. A borda HTTP responde 403 e, pelo `payload`
 * (ver `handleApiError`), devolve `code` e `resource`: a tela mostra o aviso de
 * limite com o caminho de contratação em vez de só repetir o texto.
 */
export class QuotaError extends Error {
  status = 403;
  payload: { code: "QUOTA_EXCEEDED"; resource: LimitResource };
  constructor(
    message: string,
    public resource: LimitResource,
  ) {
    super(message);
    this.name = "QuotaError";
    this.payload = { code: "QUOTA_EXCEEDED", resource };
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
  key: PlanQuotaKey | "aiAgents",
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
 * Agente de IA não ocupa vaga de usuário: tem cota própria (`assertAgentSeat`).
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
      user: { ...HUMAN_ONLY, status: { notIn: SEAT_FREE_USER_STATUSES } },
    },
  });
  if (!withinQuota(limit, used)) {
    throw new QuotaError(limitReachedMessage("users"), "users");
  }
}

/** Agentes de IA do escritório que ocupam a cota: todos menos os revogados. */
export function countAgentSeats(
  tenantId: string,
  db: Db = prisma,
): Promise<number> {
  return db.tenantMembership.count({
    where: {
      tenantId,
      active: true,
      user: { kind: AGENT_KIND, status: { notIn: SEAT_FREE_USER_STATUSES } },
    },
  });
}

/**
 * Recusa agente de IA novo quando `limits.aiAgents` já está ocupado. Sem
 * número gravado o limite é 0. Chamar com a transação já travada
 * (`lockTenantQuota(tx, tenantId, "aiAgents")`).
 */
export async function assertAgentSeat(tenantId: string, db: Db): Promise<void> {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: { entitlements: true },
  });
  const used = await countAgentSeats(tenantId, db);
  if (!withinQuota(aiAgentLimit(tenant?.entitlements ?? null), used)) {
    throw new QuotaError(limitReachedMessage("aiAgents"), "aiAgents");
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
      limitReachedMessage("activeProcesses"),
      "activeProcesses",
    );
  }
}

export const BYTES_PER_GB = 1024 * 1024 * 1024;

/**
 * Bytes persistidos que pertencem ao escritório (A5.6, auditoria do
 * armazenamento real):
 *
 *  - modelos de documento (`DocumentTemplate.content`);
 *  - documentos gerados (`GeneratedDocument.content` + o snapshot `data`),
 *    atribuídos pelo CLIENTE (obrigatório em todo documento gerado), com o
 *    processo ou o modelo como reserva, e contados UMA vez só;
 *  - logotipo e identidade visual dos documentos (`Setting`
 *    `documentos.logo` e `documentos.identidade-visual`), gravados no banco
 *    do escritório.
 *
 * Fora da conta, de propósito: planilhas de importação em `var/imports`
 * (temporárias, apagadas em ~24h), `public/uploads` (imagens do blog e fotos
 * de perfil: pertencem à plataforma/pessoa, não a um escritório) e dados
 * estruturados do banco (cadastros, prazos). Hoje o sistema não guarda
 * anexos de cliente/processo em disco; se passar a guardar, o tamanho
 * entra AQUI, com o `tenantId` do dono.
 *
 * Com `db` = transação travada, a leitura enxerga o que a própria transação
 * já gravou e respeita a ordem da trava. A cota `storageGb` da ponte é o teto;
 * o que não foi calculado não entra como ilimitado.
 */
export async function usedStorageBytes(
  tenantId: string,
  db: Db = prisma,
): Promise<number> {
  const rows = await db.$queryRaw<{ bytes: bigint | number }[]>`
    SELECT (
      COALESCE((
        SELECT SUM(octet_length("content"))
        FROM "DocumentTemplate"
        WHERE "tenantId" = ${tenantId}
      ), 0)
      + COALESCE((
        SELECT SUM(octet_length(d."content") + COALESCE(octet_length(d."data"::text), 0))
        FROM "GeneratedDocument" d
        LEFT JOIN "Client" c ON c."id" = d."clientId"
        LEFT JOIN "Process" p ON p."id" = d."processId"
        LEFT JOIN "DocumentTemplate" t ON t."id" = d."templateId"
        WHERE COALESCE(c."tenantId", p."tenantId", t."tenantId") = ${tenantId}
      ), 0)
      + COALESCE((
        SELECT SUM(octet_length("value"))
        FROM "Setting"
        WHERE "tenantId" = ${tenantId}
          AND "key" IN ('documentos.logo', 'documentos.identidade-visual')
      ), 0)
    ) AS bytes
  `;
  const bytes = rows[0]?.bytes ?? 0;
  return typeof bytes === "bigint" ? Number(bytes) : bytes;
}

/**
 * Recusa a gravação quando `extraBytes` estoura `limits.storageGb`.
 * `extraBytes <= 0` (liberar espaço) nunca é recusado, mesmo acima da cota.
 * `capBytes` só existe para teste: troca o teto derivado de `storageGb`.
 */
export async function assertStorageRoom(
  tenantId: string,
  extraBytes: number,
  db: Db = prisma,
  capBytes?: number,
): Promise<void> {
  const incoming = Math.floor(extraBytes);
  if (incoming <= 0) return;
  let cap = capBytes;
  if (cap === undefined) {
    const limitGb = await storedQuota(tenantId, "storageGb", db);
    if (limitGb === null) return;
    cap = limitGb * BYTES_PER_GB;
  }
  const used = await usedStorageBytes(tenantId, db);
  if (!withinQuota(cap, used, incoming)) {
    throw new QuotaError(limitReachedMessage("storage"), "storage");
  }
}

/**
 * Confere o espaço e grava na MESMA transação, sob a trava da cota do
 * escritório: uploads simultâneos não leem o mesmo uso antigo (A5.6).
 */
export async function withStorageReservation<T>(
  tenantId: string,
  extraBytes: number,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  capBytes?: number,
): Promise<T> {
  return withQuotaLock(prisma, tenantId, "storageGb", async (tx) => {
    await assertStorageRoom(tenantId, extraBytes, tx, capBytes);
    return fn(tx);
  });
}

/** Bytes UTF-8 de um texto que vai para o banco. */
export function utf8Bytes(text: string): number {
  return Buffer.byteLength(text, "utf8");
}

/** Bytes UTF-8 de um valor JSON que vai para o banco (snapshot de documento). */
export function jsonBytes(value: unknown): number {
  return utf8Bytes(JSON.stringify(value ?? null));
}
