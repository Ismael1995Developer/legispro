/**
 * A5.1B — backfill da distribuição de comunicações antigas por OAB.
 * Plano: docs/legispro/DISTRIBUICAO-OAB.md.
 *
 *   npx tsx scripts/organizacao/backfill-distribuicao.ts            # simula
 *   npx tsx scripts/organizacao/backfill-distribuicao.ts --aplicar  # grava
 *
 * Rode DEPOIS de configurar o departamento das OABs: sem departamento
 * configurado não há evidência e nada é distribuído. Idempotente; nunca
 * muda processo, nem sugestão decidida por pessoa. Fora de banco local,
 * exige `--confirmar=<nome do banco>` (a execução em produção é da FORGE).
 * Imprime só contagens por escritório (id).
 */
import { PrismaClient } from "@prisma/client";
import { isLocalScriptDatabase } from "../../src/lib/test-support/script-database-guard";
import {
  backfillTenantDistribution,
  distributionReport,
} from "../../src/lib/organizacao/backfill-distribuicao";

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--aplicar");
  const url = process.env.DATABASE_URL ?? "";
  const database = (() => {
    try {
      return decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
    } catch {
      return "";
    }
  })();
  if (!database) throw new Error("DATABASE_URL ausente ou inválida.");
  const confirmed = args
    .find((a) => a.startsWith("--confirmar="))
    ?.split("=")[1];
  if (apply && !isLocalScriptDatabase(url) && confirmed !== database) {
    throw new Error(
      `Banco não local. Para gravar, repita com --confirmar=${database} (só com autorização da FORGE).`,
    );
  }
  const prisma = new PrismaClient();
  try {
    const tenants = await prisma.tenant.findMany({ select: { id: true } });
    for (const { id } of tenants) {
      const result = await backfillTenantDistribution(prisma, id, { apply });
      console.log(JSON.stringify({ event: "DISTRIBUTION", ...result }));
      console.log(
        JSON.stringify({
          event: "REPORT",
          tenantId: id,
          ...(await distributionReport(prisma, id)),
        }),
      );
    }
    console.log(
      JSON.stringify({ event: "DONE", apply, tenants: tenants.length }),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
