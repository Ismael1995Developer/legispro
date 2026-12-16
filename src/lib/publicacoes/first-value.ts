/**
 * Feature-074.7/074.10: medição do primeiro valor no painel.
 *
 * Grava só a PRIMEIRA vez de cada etapa por escritório e origem (a chave
 * deduplica). Nunca grava pessoa, texto, CNJ, OAB ou nome. O modo suporte e
 * os administradores da plataforma não contam (acesso interno).
 */

import { z } from "zod";
import type { Prisma, PrismaClient } from "@prisma/client";

export const FIRST_VALUE_KINDS = ["analysis_done", "task_confirmed"] as const;
export const FIRST_VALUE_ORIGINS = ["exemplo", "usuario"] as const;

export type FirstValueKind = (typeof FIRST_VALUE_KINDS)[number];
export type FirstValueOrigin = (typeof FIRST_VALUE_ORIGINS)[number];

export const firstValueEventSchema = z
  .object({
    kind: z.enum(FIRST_VALUE_KINDS),
    origin: z.enum(FIRST_VALUE_ORIGINS),
  })
  .strict();

type Db = PrismaClient | Prisma.TransactionClient;

export async function recordFirstValue(
  db: Db,
  tenantId: string,
  event: { kind: FirstValueKind; origin: FirstValueOrigin },
): Promise<void> {
  await db.firstValueEvent.createMany({
    data: [{ tenantId, kind: event.kind, origin: event.origin }],
    skipDuplicates: true,
  });
}

export type FirstValueCounts = Record<
  FirstValueKind,
  Record<FirstValueOrigin, number>
>;

/** Escritórios que chegaram a cada etapa pela primeira vez no período. */
export async function countFirstValue(
  db: Db,
  range: { from: Date; to: Date },
): Promise<FirstValueCounts> {
  const rows = await db.firstValueEvent.groupBy({
    by: ["kind", "origin"],
    where: { firstAt: { gte: range.from, lt: range.to } },
    _count: { _all: true },
  });
  const counts = Object.fromEntries(
    FIRST_VALUE_KINDS.map((kind) => [
      kind,
      Object.fromEntries(FIRST_VALUE_ORIGINS.map((origin) => [origin, 0])),
    ]),
  ) as FirstValueCounts;
  for (const row of rows) {
    const kind = row.kind as FirstValueKind;
    const origin = row.origin as FirstValueOrigin;
    if (counts[kind] && origin in counts[kind]) {
      counts[kind][origin] = row._count._all;
    }
  }
  return counts;
}
