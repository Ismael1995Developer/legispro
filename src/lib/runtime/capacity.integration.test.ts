/**
 * Leitura real do `pg_stat_activity` (falso crítico do Pool Prisma 10/10):
 * a consulta da coleta não conta como utilização e transação aberta e parada
 * aparece separada das conexões ociosas comuns.
 */
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { prisma } from "@/lib/prisma";
import { APP_DB_NAME, readConnections } from "./capacity";

function withAppName(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set("application_name", APP_DB_NAME);
  parsed.searchParams.set("connection_limit", "1");
  return parsed.toString();
}

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "capacidade: conexões lidas do pg_stat_activity (banco de teste)",
  () => {
    const other = new PrismaClient({
      datasources: { db: { url: withAppName(process.env.DATABASE_URL!) } },
    });

    afterAll(async () => {
      await other.$disconnect();
    });

    it("a própria consulta de coleta não aparece como conexão ativa", async () => {
      await prisma.$queryRaw`SELECT 1`;
      const snapshot = await readConnections();
      expect(snapshot).not.toBeNull();
      expect(snapshot!.app.active).toBe(0);
      expect(snapshot!.app.open).toBeGreaterThanOrEqual(
        snapshot!.app.active +
          snapshot!.app.idle +
          snapshot!.app.idleInTransaction,
      );
      expect(snapshot!.max).toBeGreaterThan(0);
    });

    it("transação aberta e parada é contada como idle in transaction, não como idle", async () => {
      let release!: () => void;
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      let opened!: () => void;
      const ready = new Promise<void>((resolve) => {
        opened = resolve;
      });
      const tx = other.$transaction(
        async (client) => {
          await client.$queryRaw`SELECT 1`;
          opened();
          await hold;
        },
        { timeout: 20_000 },
      );
      await ready;
      try {
        const snapshot = await readConnections();
        expect(snapshot!.app.idleInTransaction).toBeGreaterThanOrEqual(1);
        expect(snapshot!.app.longestIdleInTransactionSeconds).not.toBeNull();
        expect(snapshot!.app.longestTransactionSeconds).not.toBeNull();
      } finally {
        release();
        await tx;
      }
      const after = await readConnections();
      expect(after!.app.idleInTransaction).toBe(0);
    });
  },
);
