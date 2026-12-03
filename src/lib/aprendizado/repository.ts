/**
 * Guia Inteligente — persistência do aprendizado.
 *
 * Tudo é por ESCRITÓRIO + PESSOA (+ identificador e versão da orientação).
 * Um escritório não enxerga o progresso de outro, nem uma pessoa o de outra:
 * toda consulta e toda gravação levam `tenantId` e `userId` do servidor
 * (sessão), nunca do corpo da requisição.
 *
 * Reiniciar o escritório não apaga nada: sobe o ciclo (`epoch`) e o progresso
 * gravado em ciclo anterior deixa de contar. É um único UPSERT, vale para todas
 * as pessoas de uma vez e é seguro de repetir.
 *
 * Aprendizado NÃO é termo obrigatório nem consentimento legal: nenhuma tabela
 * ou função aqui toca nesses registros.
 */
import { GUIDES } from "./guides";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { findGuide, guideId } from "./guides";

export class LearningError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "LearningError";
  }
}

export interface LearningSnapshot {
  /** Orientações automáticas ligadas para esta pessoa (padrão: sim). */
  enabled: boolean;
  /** Ciclo atual do escritório. */
  epoch: number;
  /** `chave@versão` das orientações já entendidas no ciclo atual. */
  understood: string[];
}

export async function currentEpoch(
  tenantId: string,
  db: DbClient = prisma,
): Promise<number> {
  const state = await db.tenantLearningState.findUnique({
    where: { tenantId },
    select: { epoch: true },
  });
  return state?.epoch ?? 0;
}

export async function getLearning(
  tenantId: string,
  userId: number,
  db: DbClient = prisma,
): Promise<LearningSnapshot> {
  const [epoch, preference] = await Promise.all([
    currentEpoch(tenantId, db),
    db.learningPreference.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
      select: { enabled: true },
    }),
  ]);
  const rows = await db.learningProgress.findMany({
    where: { tenantId, userId, epoch },
    select: { guideKey: true, guideVersion: true },
  });
  return {
    enabled: preference?.enabled ?? true,
    epoch,
    understood: rows.map((r) => guideId(r.guideKey, r.guideVersion)),
  };
}

/**
 * "Entendi". Só aceita orientação que existe no catálogo (nome e versão).
 * Idempotente: repetir não duplica e não muda o momento original dentro do
 * mesmo ciclo.
 */
export async function markUnderstood(
  tenantId: string,
  userId: number,
  key: string,
  version: number,
  db: DbClient = prisma,
): Promise<void> {
  if (!Number.isInteger(version) || !findGuide(key, version)) {
    throw new LearningError("Orientação desconhecida.", 400);
  }
  const epoch = await currentEpoch(tenantId, db);
  const where = {
    tenantId_userId_guideKey_guideVersion: {
      tenantId,
      userId,
      guideKey: key,
      guideVersion: version,
    },
  };
  const existing = await db.learningProgress.findUnique({
    where,
    select: { epoch: true },
  });
  if (existing?.epoch === epoch) return;
  try {
    await db.learningProgress.upsert({
      where,
      create: { tenantId, userId, guideKey: key, guideVersion: version, epoch },
      // Linha de ciclo anterior: vale de novo, com a data de agora.
      update: { epoch, understoodAt: new Date() },
    });
  } catch (error) {
    // Duplo clique: a outra chamada gravou primeiro. O resultado é o mesmo.
    if ((error as { code?: string }).code === "P2002") return;
    throw error;
  }
}

/** Ativar ou desativar as orientações automáticas da pessoa. */
export async function setEnabled(
  tenantId: string,
  userId: number,
  enabled: boolean,
  db: DbClient = prisma,
): Promise<void> {
  await db.learningPreference.upsert({
    where: { tenantId_userId: { tenantId, userId } },
    create: { tenantId, userId, enabled },
    update: { enabled },
  });
}

/**
 * "Reiniciar aprendizado" da própria pessoa: apaga só o progresso DELA neste
 * escritório e religa as orientações. Não mexe em ninguém mais.
 */
export async function resetUserLearning(
  tenantId: string,
  userId: number,
  db: DbClient = prisma,
): Promise<{ cleared: number }> {
  const cleared = await db.learningProgress.deleteMany({
    where: { tenantId, userId },
  });
  await setEnabled(tenantId, userId, true, db);
  return { cleared: cleared.count };
}

/**
 * Reinício do ESCRITÓRIO (nova contratação confirmada): sobe o ciclo. A
 * preferência de cada pessoa (ativar/desativar) é mantida: quem desligou as
 * orientações continua sem elas.
 */
export async function bumpTenantEpoch(
  tenantId: string,
  reason: string,
  db: DbClient | Prisma.TransactionClient = prisma,
): Promise<number> {
  const state = await db.tenantLearningState.upsert({
    where: { tenantId },
    create: { tenantId, epoch: 1, resetReason: reason, resetAt: new Date() },
    update: {
      epoch: { increment: 1 },
      resetReason: reason,
      resetAt: new Date(),
    },
    select: { epoch: true },
  });
  return state.epoch;
}

/**
 * Upgrade: o escritório ganhou módulos. As orientações que dependem deles
 * (`requiresModule`) voltam a ser apresentadas a todas as pessoas, e SÓ elas:
 * o restante do progresso fica. Quem desligou as orientações continua sem
 * elas (a preferência não muda). Idempotente: repetir não faz nada, porque
 * só roda para módulos que NÃO estavam ativos antes.
 */
export async function presentGuidesForNewModules(
  tenantId: string,
  newModules: readonly string[],
  db: DbClient | Prisma.TransactionClient = prisma,
): Promise<{ guides: string[]; cleared: number }> {
  const keys = [
    ...new Set(
      GUIDES.filter(
        (g) => g.requiresModule && newModules.includes(g.requiresModule),
      ).map((g) => g.key),
    ),
  ];
  if (!keys.length) return { guides: [], cleared: 0 };
  const cleared = await db.learningProgress.deleteMany({
    where: { tenantId, guideKey: { in: keys } },
  });
  return { guides: keys, cleared: cleared.count };
}
