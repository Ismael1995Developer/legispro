/**
 * PR 1B — confere (e corrige) o espelho global do RBAC no `User`, usado só
 * em ROLLBACK para o código do PR 1A. Regras: docs/legispro/RBAC_POR_ESCRITORIO.md.
 *
 *   npx tsx scripts/organizacao/espelho-rbac-legado.ts            # só planeja
 *   npx tsx scripts/organizacao/espelho-rbac-legado.ts --aplicar  # grava
 *
 * Idempotente. Nunca amplia: conta em 2+ escritórios, vínculo restrito ou sem
 * vínculo ficam com o espelho neutro (sem cargo, AUTHOR). Fora de banco
 * local, gravar exige `--confirmar=<nome do banco>` (a execução em produção é
 * da FORGE). Imprime só ids, códigos e contagens.
 */
import { PrismaClient } from "@prisma/client";
import { isLocalScriptDatabase } from "../../src/lib/test-support/script-database-guard";
import {
  applyLegacyMirror,
  planLegacyMirror,
} from "../../src/lib/permissions/legacy-mirror";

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
    const { plans, sharedAccountsWithOverrides } =
      await planLegacyMirror(prisma);
    const byReason = new Map<string, number>();
    for (const plan of plans) {
      byReason.set(plan.reason, (byReason.get(plan.reason) ?? 0) + 1);
      console.log(
        JSON.stringify({
          event: "MIRROR",
          userId: plan.userId,
          reason: plan.reason,
          fromRole: plan.from.role,
          toRole: plan.to.role,
        }),
      );
    }
    for (const [reason, count] of byReason) {
      console.log(JSON.stringify({ event: "PLAN", reason, count }));
    }
    console.log(
      JSON.stringify({
        event: "SHARED_OVERRIDES",
        sharedAccountsWithOverrides,
      }),
    );
    if (apply) {
      const applied = await applyLegacyMirror(prisma, plans);
      console.log(JSON.stringify({ event: "APPLIED", ...applied }));
    }
    console.log(
      JSON.stringify({ event: "DONE", apply, planned: plans.length }),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
