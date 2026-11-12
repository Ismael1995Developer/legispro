import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const prismaMock = vi.hoisted(() => ({ tenant: { updateMany: vi.fn() } }));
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
    prismaMock.tenant.updateMany.mockResolvedValue({ count: 1 });
  });

  it("503 quando o segredo da ponte não está configurado", async () => {
    delete process.env.LEGISPRO_PLATFORM_SECRET;
    expect((await call({ modules: [] })).status).toBe(503);
    expect(prismaMock.tenant.updateMany).not.toHaveBeenCalled();
  });

  it("401 sem o header ou com segredo errado", async () => {
    expect((await call({ modules: [] }, { secret: null })).status).toBe(401);
    expect((await call({ modules: [] }, { secret: "errado" })).status).toBe(
      401,
    );
    expect(prismaMock.tenant.updateMany).not.toHaveBeenCalled();
  });

  it("400 para módulo desconhecido, corpo inválido ou slug inválido", async () => {
    expect((await call({ modules: ["xpto"] })).status).toBe(400);
    expect((await call({ modules: "processos" })).status).toBe(400);
    expect((await call("não é json")).status).toBe(400);
    expect((await call({ modules: [] }, { slug: "../x" })).status).toBe(400);
    expect(prismaMock.tenant.updateMany).not.toHaveBeenCalled();
  });

  it("404 quando o escritório não existe", async () => {
    prismaMock.tenant.updateMany.mockResolvedValue({ count: 0 });
    expect((await call({ modules: ["processos"] })).status).toBe(404);
  });

  it("grava os módulos, sempre com o essencial, filtrando só pelo slug", async () => {
    const res = await call({ modules: ["honorarios", "honorarios"] });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      ok: true,
      modules: ["essencial", "honorarios"],
    });
    expect(prismaMock.tenant.updateMany).toHaveBeenCalledWith({
      where: { slug: "escritorio-a" },
      data: { entitlements: { modules: ["essencial", "honorarios"] } },
    });
  });
});
