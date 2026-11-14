import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({ $queryRaw: vi.fn() }));
const getPendingMigrations = vi.hoisted(() => vi.fn());
vi.mock("@/lib/runtime/pending-migrations", () => ({ getPendingMigrations }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { GET } = await import("./route");

describe("GET /api/health — Fase 1.3A (DEPLOY-7)", () => {
  beforeEach(() => {
    getPendingMigrations.mockResolvedValue([]);
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("banco OK → 200 {status:ok}", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("banco indisponível → 503 {status:error}, nunca expõe detalhe do erro", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    prismaMock.$queryRaw.mockRejectedValue(
      new Error(
        "connect ECONNREFUSED postgresql://legispro:supersecret@legispro_postgres:5432/legispro",
      ),
    );
    const res = await GET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toEqual({ status: "error" });
    // A resposta ao cliente nunca contém a mensagem do erro (que poderia
    // vazar a DATABASE_URL) — só {status:"error"}, o motivo real fica só no
    // log do servidor via console.error.
    expect(JSON.stringify(body)).not.toContain("legispro_postgres");
    expect(JSON.stringify(body)).not.toContain("supersecret");
    consoleErrorSpy.mockRestore();
  });

  it("imagem com migration que o banco não aplicou → 503, só a contagem (nunca os nomes)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    prismaMock.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    getPendingMigrations.mockResolvedValue(["20261114120000_nova"]);

    const res = await GET();

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toEqual({ status: "migrations_pending", pending: 1 });
    expect(JSON.stringify(body)).not.toContain("20261114120000_nova");
    spy.mockRestore();
  });

  it("não conseguir conferir as migrations não derruba o health", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    prismaMock.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    getPendingMigrations.mockRejectedValue(new Error("fs indisponível"));

    const res = await GET();

    expect(res.status).toBe(200);
    spy.mockRestore();
  });

  it("pasta de migrations desconhecida (null) → 200", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    getPendingMigrations.mockResolvedValue(null);
    expect((await GET()).status).toBe(200);
  });
});
