import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const prismaMock = vi.hoisted(() => {
  const mock = {
    tenant: { findUnique: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  mock.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn(mock),
  );
  return mock;
});
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { PUT } from "./route";

const SECRET = "segredo-de-teste-da-ponte";

function call(
  body: unknown,
  opts: { secret?: string | null; slug?: string } = {},
) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (opts.secret !== null)
    headers["x-platform-secret"] = opts.secret ?? SECRET;
  return PUT(
    new NextRequest("http://localhost/api/platform/tenants/x/entitlements", {
      method: "PUT",
      headers,
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug: opts.slug ?? "escritorio-a" }) },
  );
}

describe("PUT /api/platform/tenants/:slug/entitlements", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
    prismaMock.tenant.findUnique.mockResolvedValue({
      id: "t-a",
      entitlements: null,
    });
    prismaMock.tenant.update.mockResolvedValue({});
  });

  it("503 quando o segredo da ponte não está configurado", async () => {
    delete process.env.LEGISPRO_PLATFORM_SECRET;
    expect((await call({ modules: [] })).status).toBe(503);
    expect(prismaMock.tenant.update).not.toHaveBeenCalled();
  });

  it("401 sem o header ou com segredo errado", async () => {
    expect((await call({ modules: [] }, { secret: null })).status).toBe(401);
    expect((await call({ modules: [] }, { secret: "errado" })).status).toBe(
      401,
    );
    expect(prismaMock.tenant.update).not.toHaveBeenCalled();
  });

  it("400 para módulo desconhecido, corpo inválido ou slug inválido", async () => {
    expect((await call({ modules: ["xpto"] })).status).toBe(400);
    expect((await call({ modules: "processos" })).status).toBe(400);
    expect((await call("não é json")).status).toBe(400);
    expect((await call({ modules: [] }, { slug: "../x" })).status).toBe(400);
    expect(prismaMock.tenant.update).not.toHaveBeenCalled();
  });

  it("404 quando o escritório não existe", async () => {
    prismaMock.tenant.findUnique.mockResolvedValue(null);
    expect((await call({ modules: ["processos"] })).status).toBe(404);
  });

  it("grava os módulos, sempre com o essencial, resolvendo o escritório só pelo slug", async () => {
    const res = await call({ modules: ["honorarios", "honorarios"] });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      ok: true,
      modules: ["essencial", "honorarios"],
    });
    expect(prismaMock.tenant.findUnique).toHaveBeenCalledWith({
      where: { slug: "escritorio-a" },
      select: { id: true },
    });
    expect(prismaMock.tenant.update).toHaveBeenCalledWith({
      where: { id: "t-a" },
      data: { entitlements: { modules: ["essencial", "honorarios"] } },
    });
    // plano novo (antes: nenhum) é auditado
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
  });
});
