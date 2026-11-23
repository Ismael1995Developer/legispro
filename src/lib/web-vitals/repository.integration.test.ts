/**
 * Feature-046.9 — Web Vitals no PostgreSQL REAL (TEST_DATABASE_URL; sem a
 * variável a suíte é pulada). O repositório usa o `prisma` global: rode com
 * DATABASE_URL apontando para o mesmo banco.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import { prisma } from "@/lib/prisma";
import { pruneWebVitals, recordWebVital, webVitalsP75 } from "./repository";

const PAGE = `/teste-046-9-${Date.now()}`;
const NOW = new Date("2026-11-23T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!isLocalDb)("Web Vitals (PostgreSQL)", DB_TEST_OPTIONS, () => {
  const sem = { random: () => 1 }; // sem limpeza ocasional no meio do teste

  beforeAll(async () => {
    for (const valor of [1000, 2000, 3000, 4000]) {
      await recordWebVital(
        { metrica: "LCP", valor, pagina: `${PAGE}/42?x=1` },
        { now: NOW, ...sem },
      );
    }
    await recordWebVital(
      { metrica: "LCP", valor: 9000, pagina: PAGE },
      { now: new Date(NOW.getTime() - 40 * DAY), ...sem },
    );
  });

  afterAll(async () => {
    await prisma.webVitalSample.deleteMany({
      where: { page: { startsWith: PAGE } },
    });
  });

  it("grava a página normalizada e calcula o p75 dos últimos dias", async () => {
    const rows = (await webVitalsP75(7, NOW)).filter((r) =>
      r.page.startsWith(PAGE),
    );
    expect(rows).toEqual([
      { page: `${PAGE}/:id`, metric: "LCP", p75: 3250, samples: 4 },
    ]);
  });

  it("limpeza apaga só o que tem mais de 30 dias", async () => {
    expect(await pruneWebVitals(NOW)).toBeGreaterThanOrEqual(1);
    expect(await prisma.webVitalSample.count({ where: { page: PAGE } })).toBe(
      0,
    );
    expect(
      await prisma.webVitalSample.count({ where: { page: `${PAGE}/:id` } }),
    ).toBe(4);
  });
});
