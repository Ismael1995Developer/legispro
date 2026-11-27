/**
 * Suporte dos testes de integração (PostgreSQL REAL). NÃO é código de
 * produção — só os `*.integration.test.ts` importam daqui.
 *
 * Banco: TEST_DATABASE_URL, só localhost/127.0.0.1 (banco descartável já
 * migrado com `prisma migrate deploy`, ex.: o `legispro_paralelo` da porta
 * 5434). Sem a variável, as suítes são puladas.
 */
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "./database-guard";

export const dbUrl = process.env.TEST_DATABASE_URL ?? "";
/** Fase 2.1: mesma regra de `database-guard.ts` (local, `_test`/`_ci`,
 * nunca DATABASE_URL). O nome antigo fica para não mexer nas 19 suítes. */
export const isLocalDb = isSafeTestDatabase(dbUrl);
/** Postgres em Docker (Windows) é lento para o timeout padrão de 5 s. */
export const DB_TEST_OPTIONS = { timeout: 60_000 };

export function createTestPrisma(): PrismaClient {
  return new PrismaClient({ datasources: { db: { url: dbUrl } } });
}
