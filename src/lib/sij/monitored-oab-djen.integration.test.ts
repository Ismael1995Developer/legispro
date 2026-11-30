/**
 * Bloco A2.2 — o DJEN usa a OAB unificada (`MonitoredOab.djenEnabled`), com o
 * limite do plano na trava e espelho em `Setting.djen_oabs`; MJ-004 (sem OAB
 * do ambiente). PostgreSQL REAL (`_test`/`_ci`), dados sintéticos, sem rede.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.TEST_DATABASE_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import { DJEN_KEYS, getDjenOabs } from "@/lib/djen/client";
import {
  addMonitoredOab,
  applyPlatformOabAction,
  getTenantOabPanel,
  removeMonitoredOab,
  replaceDjenSelection,
  requestSijMonitoring,
  setDjenEnabled,
} from "./monitored-oab";

const suffix = randomUUID().slice(0, 8);
const A = `djen-a-${suffix}`;
const B = `djen-b-${suffix}`;
const PLAN2 = {
  modules: ["essencial", "processos", "sij"],
  limits: { djenOabs: 2 },
};
const BASIC = { modules: ["essencial", "processos"] };
let actorId = 0;

const settingOf = async (tenantId: string, key: string) =>
  (
    await prisma.setting.findFirst({
      where: { tenantId, key },
      select: { value: true },
    })
  )?.value ?? null;

describe.skipIf(!isLocalDb)(
  "A2.2 — DJEN pela OAB unificada (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    beforeAll(async () => {
      await prisma.tenant.create({
        data: { id: A, slug: A, name: "Escritório A", entitlements: PLAN2 },
      });
      await prisma.tenant.create({
        data: { id: B, slug: B, name: "Escritório B", entitlements: BASIC },
      });
      actorId = (
        await prisma.user.create({
          data: {
            name: "Admin sintético",
            email: `admin-djen-${suffix}@exemplo.test`,
            passwordHash: "x",
            role: "ADMIN",
            status: "ACTIVE",
            active: true,
          },
        })
      ).id;
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.setting.deleteMany({ where: { tenantId: id } });
        await prisma.monitoredOab.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.auditLog.deleteMany({ where: { actorId } });
      await prisma.user.delete({ where: { id: actorId } });
      await prisma.$disconnect();
    });

    it("sem OAB nenhuma: o DJEN não tem o que consultar (MJ-004)", async () => {
      process.env.OFFICE_OAB = "OAB/RS 137.760";
      try {
        expect(await getDjenOabs(A)).toMatchObject({
          oabs: [],
          fonte: "nenhuma",
        });
      } finally {
        delete process.env.OFFICE_OAB;
      }
    });

    it("liga o DJEN por OAB até o limite do plano, mesmo com cliques simultâneos", async () => {
      const ids: number[] = [];
      for (const n of ["91001", "91002", "91003"]) {
        ids.push(
          (await addMonitoredOab({ tenantId: A, uf: "RS", number: n, actorId }))
            .id,
        );
      }
      const results = await Promise.allSettled(
        ids.map((id) =>
          setDjenEnabled({ tenantId: A, id, enabled: true, actorId }),
        ),
      );
      const ok = results.filter((r) => r.status === "fulfilled");
      const refused = results.filter((r) => r.status === "rejected");
      expect(ok).toHaveLength(2);
      expect(refused).toHaveLength(1);
      expect((refused[0] as PromiseRejectedResult).reason).toMatchObject({
        status: 409,
        code: "OAB_LIMIT",
      });
      const state = await getDjenOabs(A);
      expect(state).toMatchObject({ fonte: "config", limit: 2 });
      expect(state.oabs).toHaveLength(2);
      // Espelho para a imagem anterior: mesma lista, mesma ordem.
      expect(JSON.parse((await settingOf(A, DJEN_KEYS.lista))!)).toEqual(
        state.oabs,
      );
      const panel = await getTenantOabPanel(A);
      expect(panel.djen).toEqual({ limit: 2, enabled: 2 });
      expect(panel.sijEntitled).toBe(true);
    });

    it("desligar libera vaga; a rota antiga grava na OAB unificada e respeita o limite", async () => {
      const rows = await prisma.monitoredOab.findMany({
        where: { tenantId: A },
        orderBy: { id: "asc" },
      });
      await setDjenEnabled({
        tenantId: A,
        id: rows.find((r) => r.djenEnabled)!.id,
        enabled: false,
        actorId,
      });
      expect((await getDjenOabs(A)).oabs).toHaveLength(1);

      await expect(
        replaceDjenSelection({
          tenantId: A,
          actorId,
          oabs: [
            { numero: "1", uf: "RS" },
            { numero: "2", uf: "RS" },
            { numero: "3", uf: "RS" },
          ],
        }),
      ).rejects.toMatchObject({ code: "OAB_LIMIT" });

      await replaceDjenSelection({
        tenantId: A,
        actorId,
        oabs: [
          { numero: "91003", uf: "RS" },
          { numero: "0092000", uf: "sc" },
        ],
      });
      const state = await getDjenOabs(A);
      expect(state.oabs.map((o) => `${o.uf}:${o.numero}`).sort()).toEqual([
        "RS:91003",
        "SC:92000",
      ]);
      // Quem saiu da lista só desligou o DJEN: a linha continua.
      expect(await prisma.monitoredOab.count({ where: { tenantId: A } })).toBe(
        4,
      );
      expect(
        (
          await prisma.monitoredOab.findFirstOrThrow({
            where: { tenantId: A, uf: "SC", number: "92000" },
          })
        ).source,
      ).toBe("DJEN");

      await replaceDjenSelection({ tenantId: A, actorId, oabs: [] });
      expect(await getDjenOabs(A)).toMatchObject({
        oabs: [],
        fonte: "nenhuma",
      });
      expect(await settingOf(A, DJEN_KEYS.lista)).toBeNull();
    });

    it("remover: recusa com SIJ pedido; permite sem SIJ; nunca toca outro escritório", async () => {
      const row = await prisma.monitoredOab.findFirstOrThrow({
        where: { tenantId: A, number: "91001" },
      });
      await requestSijMonitoring({ tenantId: A, id: row.id, actorId });
      await expect(
        removeMonitoredOab({ tenantId: A, id: row.id, actorId }),
      ).rejects.toMatchObject({ status: 409, code: "SIJ_IN_USE" });
      await applyPlatformOabAction(row.id, {
        action: "suspend",
        actor: "plataforma-teste",
      });
      await expect(
        removeMonitoredOab({ tenantId: B, id: row.id, actorId }),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        setDjenEnabled({ tenantId: B, id: row.id, enabled: true, actorId }),
      ).rejects.toMatchObject({ status: 404 });
      await removeMonitoredOab({ tenantId: A, id: row.id, actorId });
      expect(await prisma.monitoredOab.count({ where: { id: row.id } })).toBe(
        0,
      );
    });

    it("escritório antes do backfill continua com a lista antiga do DJEN", async () => {
      await prisma.setting.create({
        data: {
          tenantId: B,
          key: DJEN_KEYS.lista,
          value: JSON.stringify([{ numero: "93001", uf: "PR" }]),
        },
      });
      expect(await getDjenOabs(B)).toMatchObject({
        fonte: "config",
        oabs: [{ numero: "93001", uf: "PR" }],
      });
      const panel = await getTenantOabPanel(B);
      expect(panel.sijEntitled).toBe(false);
      expect(panel.oabs).toEqual([]);
    });
  },
);
