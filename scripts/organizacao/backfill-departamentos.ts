/**
 * A5.1A — backfill do departamento responsável de clientes e processos.
 * Plano completo: docs/legispro/DEPARTAMENTOS-RESPONSABILIDADE.md.
 *
 *   npx tsx scripts/organizacao/backfill-departamentos.ts            # só confere
 *   npx tsx scripts/organizacao/backfill-departamentos.ts --aplicar  # grava
 *
 * Idempotente: só preenche onde o departamento ainda é nulo e nunca troca
 * um vínculo existente. Fora de banco local, exige
 * `--confirmar=<nome do banco>` (a execução em produção é da FORGE).
 * Imprime só contagens por escritório (id), nunca dado de cliente.
 */
import { PrismaClient } from "@prisma/client";
import { isLocalScriptDatabase } from "../../src/lib/test-support/script-database-guard";
import {
  backfillTenantResponsibility,
  validateTenantResponsibility,
} from "../../src/lib/organizacao/backfill";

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
    let failures = 0;
    for (const { id } of tenants) {
      if (apply) {
        const r = await backfillTenantResponsibility(prisma, id);
        console.log(JSON.stringify({ event: "BACKFILL", ...r }));
      }
      const report = await validateTenantResponsibility(prisma, id);
      if (!report.ok) failures++;
      console.log(JSON.stringify({ event: "INTEGRITY", ...report }));
    }
    console.log(
      JSON.stringify({
        event: "DONE",
        apply,
        tenants: tenants.length,
        failures,
      }),
    );
    if (failures > 0) process.exitCode = apply ? 1 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
