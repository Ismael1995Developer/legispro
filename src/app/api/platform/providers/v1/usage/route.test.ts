/**
 * A6.1 (Feature-068): rota de consumo da ponte. Banco simulado; qualquer rede
 * falha o teste. O exemplo `usage-v1.example.json` é o MESMO arquivo do
 * repositório da LeadForge: mudou aqui, muda lá (e a versão, se quebrar).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import example from "@/lib/providers/__fixtures__/usage-v1.example.json";

const db = vi.hoisted(() => ({
  sijIngestRun: { findMany: vi.fn(), findFirst: vi.fn() },
  integrationSyncRun: { findMany: vi.fn() },
  monitoredOab: { groupBy: vi.fn(), count: vi.fn() },
  sijRetroUsage: { findMany: vi.fn() },
  tenant: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { GET } from "./route";

const SECRET = "segredo-da-plataforma";
const fetchSpy = vi.fn(() => {
  throw new Error("a medição nunca usa a rede");
});

const call = (query: string, secret: string | null = SECRET) =>
  GET(
    new NextRequest(`http://x/api/platform/providers/v1/usage${query}`, {
      headers: secret ? { "x-platform-secret": secret } : {},
    }),
  );
const PERIOD = "?from=2026-12-01&to=2026-12-04";

const central = (at: string, over: Record<string, unknown> = {}) => ({
  trigger: "CRON",
  status: "OK",
  startedAt: new Date(at),
  finishedAt: new Date(Date.parse(at) + 60_000),
  apiCalls: 2,
  pages: 2,
  itemsReceived: 30,
  itemsNew: 10,
  itemsChanged: 1,
  itemsInvalid: 1,
  itemsDelivered: 8,
  itemsUnassigned: 2,
  itemsConflict: 0,
  errorCode: null,
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-05T12:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("LEGISPRO_PLATFORM_SECRET", SECRET);
  vi.stubEnv("SIJ_API_TOKEN", "token-sintetico");
  vi.stubGlobal("fetch", fetchSpy);
  db.sijIngestRun.findMany.mockResolvedValue([
    central("2026-12-01T12:00:00Z"),
    central("2026-12-02T12:00:00Z", {
      status: "FAILED",
      errorCode: "ABANDONED",
      apiCalls: 0,
      pages: 0,
      itemsReceived: 0,
      itemsNew: 0,
      itemsChanged: 0,
      itemsInvalid: 0,
      itemsDelivered: 0,
      itemsUnassigned: 0,
    }),
    central("2026-12-02T15:00:00Z", {
      trigger: "RETRO",
      apiCalls: 5,
      pages: 4,
    }),
  ]);
  db.sijIngestRun.findFirst.mockResolvedValue({
    finishedAt: new Date("2026-12-02T15:01:00Z"),
  });
  db.integrationSyncRun.findMany.mockResolvedValue([
    {
      trigger: "CRON",
      status: "OK",
      created: 3,
      updated: 1,
      startedAt: new Date("2026-12-01T12:00:30Z"),
    },
    {
      trigger: "CRON",
      status: "FAILED",
      created: 0,
      updated: 0,
      startedAt: new Date("2026-12-03T12:00:00Z"),
    },
  ]);
  db.monitoredOab.groupBy.mockResolvedValue([
    { uf: "RS", number: "000001", _count: { _all: 2 } },
    { uf: "SP", number: "000002", _count: { _all: 1 } },
  ]);
  db.monitoredOab.count.mockResolvedValue(2);
  db.sijRetroUsage.findMany.mockResolvedValue([
    { summary: { apiCalls: 5, lastError: "x" } },
    { summary: null },
  ]);
  db.tenant.findUnique.mockResolvedValue({ id: "t-1" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GET /api/platform/providers/v1/usage", () => {
  it("sem segredo configurado: 503; segredo errado ou ausente: 401", async () => {
    expect((await call(PERIOD, "errado")).status).toBe(401);
    expect((await call(PERIOD, null)).status).toBe(401);
    vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "");
    expect((await call(PERIOD)).status).toBe(503);
    expect(db.sijIngestRun.findMany).not.toHaveBeenCalled();
  });

  it("período e slug inválidos: 400 sem consultar o banco", async () => {
    const period = await call("?from=2026-12-04&to=2026-12-01");
    expect(period.status).toBe(400);
    expect(await period.json()).toEqual({ ok: false, error: "INVALID_PERIOD" });
    for (const slug of ["", "A_B", "../x"]) {
      const res = await call(
        `${PERIOD}&tenantSlug=${encodeURIComponent(slug)}`,
      );
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: "INVALID_SLUG" });
    }
    expect(db.tenant.findUnique).not.toHaveBeenCalled();
  });

  it("plataforma: resposta idêntica ao exemplo do contrato", async () => {
    const res = await call(PERIOD);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual(example.platform);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("escritório: resposta idêntica ao exemplo do contrato", async () => {
    const res = await call(`${PERIOD}&tenantSlug=org-exemplo`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(example.tenant);
    expect(db.sijIngestRun.findMany).not.toHaveBeenCalled();
    for (const query of [
      db.integrationSyncRun.findMany,
      db.monitoredOab.count,
      db.sijRetroUsage.findMany,
    ]) {
      expect(query.mock.calls[0]![0].where.tenantId).toBe("t-1");
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("escritório inexistente: 404", async () => {
    db.tenant.findUnique.mockResolvedValue(null);
    expect((await call(`${PERIOD}&tenantSlug=org-nada`)).status).toBe(404);
  });

  it("nunca lê mensagem de erro, conta, payload nem nome; nem devolve OAB", async () => {
    const bodies = [
      await (await call(PERIOD)).text(),
      await (await call(`${PERIOD}&tenantSlug=org-exemplo`)).text(),
    ].join();
    expect(bodies).not.toMatch(/000001|000002|org-exemplo|t-1|lastError/);
    const selects = JSON.stringify(
      [
        db.sijIngestRun.findMany,
        db.integrationSyncRun.findMany,
        db.tenant.findUnique,
      ].flatMap((query) => query.mock.calls.map(([args]) => args.select)),
    );
    expect(selects).not.toMatch(/errorMessage|accountKey|payload|name/);
  });

  it("falha interna: 500 sem detalhe", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db.sijIngestRun.findMany.mockRejectedValue(new Error("senha no banco"));
    const res = await call(PERIOD);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, error: "INTERNAL" });
    log.mockRestore();
  });
});
