/**
 * A6.1 (Feature-068) — consumo contra PostgreSQL REAL (TEST_DATABASE_URL
 * `_test`/`_ci`; sem a variável a suíte é pulada). Dados 100% sintéticos e
 * rede proibida.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  createTestPrisma,
  DB_TEST_OPTIONS,
  isLocalDb,
} from "@/lib/test-support/db";
import { loadPlatformUsage, loadTenantUsage } from "./usage-repository";

const suffix = randomUUID().slice(0, 8);
const ACCOUNT = `test-a6-${suffix}`;
const A = `a6-a-${suffix}`;
const B = `a6-b-${suffix}`;
const base = (parseInt(suffix.slice(0, 5), 16) % 800000) + 100000;
// Ano isolado: outras suítes gravam execuções do SIJ em 2026.
const PERIOD = { from: "2031-03-10", to: "2031-03-11" };
const NOW = new Date("2031-03-12T12:00:00Z");

describe.skipIf(!isLocalDb)("consumo dos provedores (banco real)", () => {
  const db = createTestPrisma();
  const fetchSpy = vi.fn(() => Promise.reject(new Error("rede proibida")));

  beforeAll(async () => {
    vi.stubGlobal("fetch", fetchSpy);
    for (const id of [A, B]) {
      await db.tenant.create({ data: { id, slug: id, name: id } });
    }
    const oab = (tenantId: string, number: number, sijStatus: string) => ({
      tenantId,
      uf: "RS",
      number: String(number),
      source: "MANUAL",
      sijStatus,
      sijAccountKey: ACCOUNT,
      sijSharedApproved: true,
      sijActivatedAt: NOW,
      sijActivatedBy: "teste",
    });
    await db.monitoredOab.createMany({
      data: [
        oab(A, base, "ACTIVE"),
        oab(B, base, "ACTIVE"), // a mesma inscrição, compartilhada
        oab(B, base + 1, "ACTIVE"),
        oab(B, base + 2, "SUSPENDED"),
      ],
    });
    await db.sijIngestRun.createMany({
      data: [
        {
          accountKey: ACCOUNT,
          trigger: "CRON",
          status: "OK",
          startedAt: new Date("2031-03-10T12:00:00Z"),
          finishedAt: new Date("2031-03-10T12:02:00Z"),
          apiCalls: 4,
          pages: 3,
        },
        {
          accountKey: ACCOUNT,
          trigger: "RETRO",
          status: "OK",
          startedAt: new Date("2031-03-10T13:00:00Z"),
          finishedAt: new Date("2031-03-10T13:02:00Z"),
          apiCalls: 6,
          pages: 6,
        },
        {
          accountKey: `${ACCOUNT}-outra`,
          trigger: "CRON",
          status: "OK",
          startedAt: new Date("2031-03-10T12:00:00Z"),
          apiCalls: 99,
        },
      ],
    });
    const delivery = (tenantId: string, at: string, created: number) => ({
      tenantId,
      provider: "SIJ",
      trigger: "CRON",
      status: "OK",
      startedAt: new Date(at),
      finishedAt: new Date(at),
      windowFrom: "2031-03-09",
      windowTo: "2031-03-10",
      created,
    });
    await db.integrationSyncRun.createMany({
      data: [
        delivery(A, "2031-03-10T12:01:00Z", 2),
        delivery(B, "2031-03-10T12:01:10Z", 5),
      ],
    });
    const monitored = await db.monitoredOab.findFirstOrThrow({
      where: { tenantId: A },
    });
    const request = await db.sijActivationRequest.create({
      data: {
        tenantId: A,
        monitoredOabId: monitored.id,
        idempotencyKey: `a6-${suffix}`,
        slaDueAt: NOW,
        status: "ACTIVATED",
      },
    });
    await db.sijRetroUsage.create({
      data: {
        tenantId: A,
        activationRequestId: request.id,
        kind: "FREE",
        months: 3,
        status: "DONE",
        summary: { apiCalls: 6 },
      },
    });
  }, 60_000);

  afterAll(async () => {
    const ids = { in: [A, B] };
    await db.integrationSyncRun.deleteMany({ where: { tenantId: ids } });
    await db.sijIngestRun.deleteMany({
      where: { accountKey: { startsWith: ACCOUNT } },
    });
    await db.tenant.deleteMany({ where: { id: ids } });
    await db.$disconnect();
    vi.unstubAllGlobals();
  });

  const options = { db, now: NOW, accountKey: ACCOUNT };

  it(
    "total da conta: retroativo uma vez, outra conta fora, entregas não somam",
    DB_TEST_OPTIONS,
    async () => {
      const usage = await loadPlatformUsage(PERIOD, options);
      const sij = usage.providers[0]!;
      expect(sij).toMatchObject({ id: "sij", measurement: "MEASURED" });
      expect(sij.totals).toMatchObject({
        calls: 10,
        callsByTrigger: { cron: 4, manual: 0, retro: 6 },
        runs: { total: 2, failed: 0, unmeasured: 0 },
      });
      expect(sij.days.map((d) => d.calls)).toEqual([10, 0]);
      expect(sij.lastSuccessAt).toBe("2031-03-10T13:02:00.000Z");
    },
  );

  it(
    "OAB compartilhada: 3 vínculos, 2 inscrições",
    DB_TEST_OPTIONS,
    async () => {
      const usage = await loadPlatformUsage(PERIOD, options);
      expect(usage.providers[0]!.oabs).toEqual({
        activeLinks: 3,
        activeDistinct: 2,
      });
    },
  );

  it("cada escritório vê só o próprio uso", DB_TEST_OPTIONS, async () => {
    const [a, b] = await Promise.all(
      [A, B].map((slug) => loadTenantUsage(slug, PERIOD, options)),
    );
    expect(a!.providers[0]).toMatchObject({
      oabsActive: 1,
      calls: null,
      deliveries: { runs: 1, created: 2 },
      retro: { callsAllTime: 6, includedInPlatformTotal: true },
    });
    expect(b!.providers[0]).toMatchObject({
      oabsActive: 2,
      deliveries: { runs: 1, created: 5 },
      retro: { callsAllTime: 0 },
    });
    expect(await loadTenantUsage("nao-existe", PERIOD, options)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
