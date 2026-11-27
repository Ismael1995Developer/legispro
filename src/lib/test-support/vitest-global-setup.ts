/**
 * Roda UMA vez, antes da suíte (vitest `globalSetup`).
 *
 * - Sem `TEST_DATABASE_URL`: nada a fazer (integração é pulada).
 * - Com `TEST_DATABASE_URL` fora das regras: ABORTA a execução com o motivo,
 *   em vez de pular em silêncio (quem definiu a variável queria integração).
 * - Com `TEST_DATABASE_URL` válida: conecta e confere `current_database()`.
 *   Pega alias, proxy, túnel ou pooler que leve a outro banco.
 */
import { PrismaClient } from "@prisma/client";
import {
  assertConnectedTestDatabase,
  checkTestDatabaseUrl,
} from "./database-guard";

export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;

  const check = checkTestDatabaseUrl(url, process.env.NODE_ENV);
  if (!check.ok) {
    throw new Error(`[testes] TEST_DATABASE_URL recusada: ${check.reason}.`);
  }

  const prisma = new PrismaClient({ datasources: { db: { url: check.url } } });
  try {
    const rows = await prisma.$queryRaw<
      { db: string }[]
    >`SELECT current_database() AS db`;
    assertConnectedTestDatabase(check, rows[0]?.db ?? "");
  } finally {
    await prisma.$disconnect();
  }
}
