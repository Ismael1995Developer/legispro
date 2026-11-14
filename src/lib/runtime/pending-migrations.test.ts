import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

import {
  getPendingMigrations,
  resetPendingMigrationsCache,
} from "./pending-migrations";

let dir: string;

beforeEach(async () => {
  vi.clearAllMocks();
  resetPendingMigrationsCache();
  dir = await mkdtemp(path.join(tmpdir(), "lp-migrations-"));
  for (const name of ["20261101_a", "20261102_b", "20261103_c"]) {
    await mkdir(path.join(dir, name));
  }
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("getPendingMigrations (Feature-031.6)", () => {
  it("tudo aplicado → nenhuma pendente", async () => {
    queryRaw.mockResolvedValue([
      { migration_name: "20261101_a" },
      { migration_name: "20261102_b" },
      { migration_name: "20261103_c" },
    ]);
    await expect(getPendingMigrations(1, dir)).resolves.toEqual([]);
  });

  it("imagem com migration que o banco não tem → pendente", async () => {
    queryRaw.mockResolvedValue([
      { migration_name: "20261101_a" },
      { migration_name: "20261102_b" },
    ]);
    await expect(getPendingMigrations(1, dir)).resolves.toEqual(["20261103_c"]);
  });

  it("banco virgem (sem _prisma_migrations) → todas pendentes", async () => {
    queryRaw.mockRejectedValue(
      new Error('relation "_prisma_migrations" does not exist'),
    );
    await expect(getPendingMigrations(1, dir)).resolves.toHaveLength(3);
  });

  it("pasta de migrations ausente → null (não dá para afirmar pendência)", async () => {
    await expect(
      getPendingMigrations(1, path.join(dir, "nao-existe")),
    ).resolves.toBeNull();
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it("guarda o resultado por 60 s (o healthcheck roda a cada 30 s)", async () => {
    queryRaw.mockResolvedValue([]);
    await getPendingMigrations(1_000, dir);
    await getPendingMigrations(30_000, dir);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    await getPendingMigrations(70_000, dir);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });
});
