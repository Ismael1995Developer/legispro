/**
 * Reconciliação financeira SOMENTE LEITURA, por escritório. Rode antes e
 * depois de cada migration do financeiro e compare as saídas.
 *
 *   npx tsx scripts/financeiro-reconciliar.ts > antes.json
 *   npx tsx scripts/financeiro-reconciliar.ts --tenant <id> > depois.json
 *   npx tsx scripts/financeiro-reconciliar.ts --comparar antes.json depois.json
 *
 * Imprime só ids, contagens e totais em centavos: nunca nome, descrição,
 * documento ou dado de cliente. `--comparar` não acessa o banco e termina
 * com código 1 se houver diferença.
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import {
  collectReconciliation,
  readSchemaState,
} from "../src/lib/financeiro/reconciliation-repository";
import { diffReconciliationRuns } from "../src/lib/financeiro/reconciliation";

function argAfter(flag: string, offset = 1): string | null {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? (process.argv[index + offset] ?? null) : null;
}

function compare(beforePath: string, afterPath: string) {
  const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
  const before = read(beforePath);
  const after = read(afterPath);
  const diffs = diffReconciliationRuns(before, after);
  const withoutTenant =
    before.withoutTenant !== after.withoutTenant
      ? [
          `lançamentos sem escritório: ${before.withoutTenant} -> ${after.withoutTenant}`,
        ]
      : [];
  console.log(JSON.stringify({ withoutTenant, tenants: diffs }, null, 2));
  if (withoutTenant.length || Object.keys(diffs).length) process.exitCode = 1;
}

async function main() {
  const beforePath = argAfter("--comparar");
  if (beforePath) {
    const afterPath = argAfter("--comparar", 2);
    if (!afterPath) throw new Error("Uso: --comparar antes.json depois.json");
    compare(beforePath, afterPath);
    return;
  }

  const prisma = new PrismaClient();
  try {
    const only = argAfter("--tenant");
    const tenants = only
      ? [{ id: only }]
      : await prisma.tenant.findMany({
          select: { id: true },
          orderBy: { id: "asc" },
        });
    const schema = await readSchemaState(prisma);
    const result: Record<string, unknown> = {};
    for (const tenant of tenants) {
      result[tenant.id] = await collectReconciliation(
        prisma,
        tenant.id,
        schema,
      );
    }
    const withoutTenant = await prisma.financialEntry.count({
      where: { tenantId: null },
    });
    console.log(
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          withoutTenant,
          tenants: result,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "falha");
  process.exitCode = 1;
});
