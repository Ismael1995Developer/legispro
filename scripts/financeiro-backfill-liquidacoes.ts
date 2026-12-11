/**
 * Backfill das liquidações (uma `pagamento` por título pago sem histórico).
 * Por padrão SÓ SIMULA; grava apenas com --apply. Não altera lançamentos.
 *
 *   npx tsx scripts/financeiro-reconciliar.ts > antes.json
 *   npx tsx scripts/financeiro-backfill-liquidacoes.ts [--tenant <id>]
 *   npx tsx scripts/financeiro-backfill-liquidacoes.ts --apply [--tenant <id>]
 *   npx tsx scripts/financeiro-reconciliar.ts > depois.json   # deve ser igual
 *
 * Imprime só ids, contagens e totais em centavos.
 */
import { PrismaClient } from "@prisma/client";
import {
  applyLegacyBackfill,
  checkSettlementCache,
  previewLegacyBackfill,
} from "../src/lib/financeiro/settlement-backfill";

function tenantArg(): string | null {
  const index = process.argv.indexOf("--tenant");
  return index >= 0 ? (process.argv[index + 1] ?? null) : null;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const prisma = new PrismaClient();
  try {
    const only = tenantArg();
    const tenants = only
      ? [{ id: only }]
      : await prisma.tenant.findMany({
          select: { id: true },
          orderBy: { id: "asc" },
        });
    const result: Record<string, unknown> = {};
    let divergentTotal = 0;
    for (const tenant of tenants) {
      const before = await previewLegacyBackfill(prisma, tenant.id);
      const applied = apply
        ? await applyLegacyBackfill(prisma, tenant.id)
        : null;
      const after = apply
        ? await previewLegacyBackfill(prisma, tenant.id)
        : null;
      const cache = await checkSettlementCache(prisma, tenant.id);
      divergentTotal += cache.divergent.length;
      result[tenant.id] = { before, applied, after, cache };
    }
    console.log(
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          mode: apply ? "apply" : "dry-run",
          tenants: result,
        },
        null,
        2,
      ),
    );
    if (divergentTotal > 0) process.exitCode = 2;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "falha");
  process.exitCode = 1;
});
