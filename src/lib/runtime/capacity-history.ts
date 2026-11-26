/**
 * Histórico de ocupação. Uma linha por minuto, 30 dias, sem pessoa e sem
 * escritório. Se a tabela ainda não existe, a leitura volta vazia e o
 * cartão diz que não há histórico — a rota de capacidade continua de pé.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_DAYS = 30;
const REMEMBER_GAP_MS = 55_000;

export interface HistoryPoint {
  at: string;
  online: number;
}

export interface CapacityHistory {
  peak24h: number | null;
  hours: HistoryPoint[];
  days7: HistoryPoint[];
  days30: HistoryPoint[];
}

let lastRemember = 0;

function undefinedTable(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2021") return true;
  const code = (error.meta as { code?: string } | undefined)?.code;
  return error.code === "P2010" && code === "42P01";
}

export async function rememberCapacity(
  sample: {
    online: number;
    configuredCeiling: number;
    memoryRatio: number;
    cpuRatio: number | null;
    eventLoopMs: number;
  },
  now: Date = new Date(),
): Promise<void> {
  if (now.getTime() - lastRemember < REMEMBER_GAP_MS) return;
  lastRemember = now.getTime();
  try {
    await prisma.$executeRaw`
      INSERT INTO "CapacitySample"
        ("checkedAt", "online", "configuredCeiling", "memoryRatio", "cpuRatio", "eventLoopMs")
      VALUES
        (${now}, ${sample.online}, ${sample.configuredCeiling}, ${sample.memoryRatio}, ${sample.cpuRatio}, ${sample.eventLoopMs})
    `;
    if (Math.random() < 0.02) {
      const cutoff = new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
      await prisma.$executeRaw`
        DELETE FROM "CapacitySample" WHERE "checkedAt" < ${cutoff}
      `;
    }
  } catch (error) {
    if (undefinedTable(error)) return;
    console.error("[capacity] histórico não gravado");
  }
}

async function buckets(
  since: Date,
  unit: "hour" | "day",
): Promise<HistoryPoint[]> {
  const rows =
    unit === "hour"
      ? await prisma.$queryRaw<Array<{ bucket: Date; online: number }>>`
          SELECT date_trunc('hour', "checkedAt") AS bucket,
                 max("online")::int AS online
          FROM "CapacitySample"
          WHERE "checkedAt" >= ${since}
          GROUP BY 1
          ORDER BY 1
        `
      : await prisma.$queryRaw<Array<{ bucket: Date; online: number }>>`
          SELECT date_trunc('day', "checkedAt") AS bucket,
                 max("online")::int AS online
          FROM "CapacitySample"
          WHERE "checkedAt" >= ${since}
          GROUP BY 1
          ORDER BY 1
        `;
  return rows.map((row) => ({
    at: new Date(row.bucket).toISOString(),
    online: Number(row.online) || 0,
  }));
}

export async function readCapacityHistory(
  now: Date = new Date(),
): Promise<CapacityHistory | null> {
  try {
    const peakRows = await prisma.$queryRaw<Array<{ peak: number | null }>>`
      SELECT max("online")::int AS peak
      FROM "CapacitySample"
      WHERE "checkedAt" >= ${new Date(now.getTime() - DAY_MS)}
    `;
    const peak = peakRows[0]?.peak;
    const [hours, days7, days30] = await Promise.all([
      buckets(new Date(now.getTime() - DAY_MS), "hour"),
      buckets(new Date(now.getTime() - 7 * DAY_MS), "day"),
      buckets(new Date(now.getTime() - 30 * DAY_MS), "day"),
    ]);
    return {
      peak24h: peak == null ? null : Number(peak),
      hours: hours.slice(-24),
      days7: days7.slice(-7),
      days30: days30.slice(-30),
    };
  } catch (error) {
    if (undefinedTable(error)) {
      return { peak24h: null, hours: [], days7: [], days30: [] };
    }
    return null;
  }
}

/** Só testes. */
export function resetCapacityHistoryForTests(): void {
  lastRemember = 0;
}
