import { readdir } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";

/**
 * Feature-031.6 — migrations que a IMAGEM traz (pasta `prisma/migrations`) e
 * o banco ainda não aplicou (`_prisma_migrations`).
 *
 * O healthcheck só fazia `SELECT 1`: uma imagem nova com migration pendente
 * subia "saudável" e quebrava em produção com P2021/P2022 sem nenhum alerta.
 *
 * Devolve `null` quando não dá para saber (pasta de migrations ausente), e
 * nesse caso o health NÃO falha — só falha quando há prova de pendência.
 */

const CACHE_MS = 60_000;
let cache: { at: number; pending: string[] | null } | null = null;

export function resetPendingMigrationsCache(): void {
  cache = null;
}

async function listImageMigrations(dir: string): Promise<string[] | null> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return null;
  }
}

async function listAppliedMigrations(): Promise<Set<string>> {
  try {
    const rows = await prisma.$queryRaw<{ migration_name: string }[]>`
      SELECT migration_name FROM _prisma_migrations
      WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    return new Set(rows.map((r) => r.migration_name));
  } catch {
    // Tabela inexistente (banco virgem): nada foi aplicado.
    return new Set();
  }
}

export async function getPendingMigrations(
  now: number = Date.now(),
  dir: string = path.join(process.cwd(), "prisma", "migrations"),
): Promise<string[] | null> {
  if (cache && now - cache.at < CACHE_MS) return cache.pending;

  const onImage = await listImageMigrations(dir);
  let pending: string[] | null = null;
  if (onImage) {
    const applied = await listAppliedMigrations();
    pending = onImage.filter((name) => !applied.has(name)).sort();
  }
  cache = { at: now, pending };
  return pending;
}
