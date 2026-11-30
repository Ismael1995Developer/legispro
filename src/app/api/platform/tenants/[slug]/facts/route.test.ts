import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const prismaMock = vi.hoisted(() => ({
  tenant: { findUnique: vi.fn() },
  tenantMembership: { count: vi.fn() },
  user: { aggregate: vi.fn() },
  client: { count: vi.fn() },
  process: { count: vi.fn() },
  dataImportBatch: { count: vi.fn() },
  // Feature-063 (LeadForge): OABs do SIJ ativas e na fila.
  monitoredOab: { count: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const djenMock = vi.hoisted(() => ({ getDjenOabs: vi.fn() }));
vi.mock("@/lib/djen/client", () => djenMock);

import { GET } from "./route";

const SECRET = "segredo-de-teste-da-ponte";

function call(opts: { secret?: string | null; slug?: string } = {}) {
  const headers: Record<string, string> = {};
  if (opts.secret !== null)
    headers["x-platform-secret"] = opts.secret ?? SECRET;
  return GET(
    new NextRequest("http://localhost/api/platform/tenants/x/facts", {
      headers,
    }),
    { params: Promise.resolve({ slug: opts.slug ?? "org-a" }) },
  );
}

describe("GET /api/platform/tenants/:slug/facts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: "t1",
      contact: null,
      createdAt: new Date(Date.now() - 10 * 86_400_000),
    });
    prismaMock.tenantMembership.count.mockResolvedValue(2);
    prismaMock.user.aggregate.mockResolvedValue({
      _max: { lastLoginAt: new Date("2026-11-20T10:00:00Z") },
    });
    prismaMock.client.count.mockResolvedValue(3);
    prismaMock.process.count.mockResolvedValue(5);
    prismaMock.dataImportBatch.count.mockResolvedValue(1);
    prismaMock.monitoredOab.count
      .mockResolvedValueOnce(2) // ativas
      .mockResolvedValueOnce(1); // pedidas ou cadastradas
    djenMock.getDjenOabs.mockResolvedValue({ oabs: [{}], limit: 1 });
  });

  it("503 sem segredo configurado e 401 com segredo errado", async () => {
    delete process.env.LEGISPRO_PLATFORM_SECRET;
    expect((await call()).status).toBe(503);
    process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
    expect((await call({ secret: null })).status).toBe(401);
    expect((await call({ secret: "errado" })).status).toBe(401);
    expect(prismaMock.tenant.findUnique).not.toHaveBeenCalled();
  });

  it("400 para slug inválido e 404 para escritório inexistente", async () => {
    expect((await call({ slug: "../x" })).status).toBe(400);
    prismaMock.tenant.findUnique.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });

  it("devolve só números e datas, sempre filtrando pelo escritório", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.facts).toEqual({
      members: 2,
      lastLoginAt: "2026-11-20T10:00:00.000Z",
      clients: 3,
      processes: 5,
      importsCompleted: 1,
      oabConfigured: true,
      sijOabsActive: 2,
      sijOabsPending: 1,
      officeContactFilled: false,
      ageDays: 10,
    });
    expect(prismaMock.monitoredOab.count).toHaveBeenCalledWith({
      where: { tenantId: "t1", sijStatus: "ACTIVE" },
    });
    expect(prismaMock.client.count).toHaveBeenCalledWith({
      where: { tenantId: "t1" },
    });
    expect(prismaMock.process.count).toHaveBeenCalledWith({
      where: { tenantId: "t1" },
    });
  });
});
