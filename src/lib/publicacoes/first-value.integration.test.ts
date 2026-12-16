/**
 * Feature-074.10 — primeiro valor por escritório contra PostgreSQL REAL
 * (TEST_DATABASE_URL; sem a variável a suíte é pulada).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { countFirstValue, recordFirstValue } from "./first-value";

describe.skipIf(!isLocalDb)(
  "primeiro valor (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const tenants = [`fv-a-${suffix}`, `fv-b-${suffix}`];
    let from: Date;

    beforeAll(async () => {
      for (const id of tenants) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
      from = new Date(Date.now() - 1000);
    });

    afterAll(async () => {
      await prisma.firstValueEvent.deleteMany({
        where: { tenantId: { in: tenants } },
      });
      await prisma.tenant.deleteMany({ where: { id: { in: tenants } } });
      await prisma.$disconnect();
    });

    it("deduplica por escritório, etapa e origem; exemplo separado do real", async () => {
      const [a, b] = tenants as [string, string];
      // Repetição (duplo clique, outra aba, outra pessoa) não soma.
      await recordFirstValue(prisma, a, {
        kind: "analysis_done",
        origin: "exemplo",
      });
      await recordFirstValue(prisma, a, {
        kind: "analysis_done",
        origin: "exemplo",
      });
      await Promise.all([
        recordFirstValue(prisma, a, {
          kind: "task_confirmed",
          origin: "exemplo",
        }),
        recordFirstValue(prisma, a, {
          kind: "task_confirmed",
          origin: "exemplo",
        }),
      ]);
      await recordFirstValue(prisma, b, {
        kind: "analysis_done",
        origin: "exemplo",
      });
      await recordFirstValue(prisma, b, {
        kind: "analysis_done",
        origin: "usuario",
      });
      await recordFirstValue(prisma, b, {
        kind: "task_confirmed",
        origin: "usuario",
      });

      const rows = await prisma.firstValueEvent.findMany({
        where: { tenantId: { in: tenants } },
      });
      expect(rows).toHaveLength(5);
      // Só etapa, origem e data: nada de pessoa ou conteúdo.
      expect(Object.keys(rows[0]!).sort()).toEqual([
        "firstAt",
        "kind",
        "origin",
        "tenantId",
      ]);

      const counts = await countFirstValue(prisma, {
        from,
        to: new Date(Date.now() + 60_000),
      });
      expect(counts.analysis_done.exemplo).toBeGreaterThanOrEqual(2);
      expect(counts.analysis_done.usuario).toBeGreaterThanOrEqual(1);
      expect(counts.task_confirmed.exemplo).toBeGreaterThanOrEqual(1);
      expect(counts.task_confirmed.usuario).toBeGreaterThanOrEqual(1);
    });

    it("o banco recusa etapa ou origem fora da lista", async () => {
      await expect(
        prisma.firstValueEvent.create({
          data: { tenantId: tenants[0]!, kind: "purchase", origin: "exemplo" },
        }),
      ).rejects.toThrow();
    });
  },
);
