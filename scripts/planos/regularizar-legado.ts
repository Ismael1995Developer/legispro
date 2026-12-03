/**
 * A5.6 — regularização de escritório antigo (sem plano gravado).
 *
 *   npx tsx scripts/planos/regularizar-legado.ts <arquivo.json>            # só confere
 *   npx tsx scripts/planos/regularizar-legado.ts <arquivo.json> --aplicar  # grava
 *
 * O arquivo (fora do Git, guardado pelo dono) tem a forma
 *   { "<slug>": { "modules": ["..."], "limits": { "users": 3, ... } } }
 * com os números que o dono decidiu; este script não inventa nenhum.
 * Quem já tem plano gravado pela ponte é recusado. Fora de banco local, exige
 * `--confirmar=<nome do banco>` (a execução em produção é da FORGE).
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { isLocalScriptDatabase } from "../../src/lib/test-support/script-database-guard";
import {
  regularizeLegacyTenant,
  type RegularizationPlan,
} from "../../src/lib/modules/legacy-regularization";
import {
  normalizeLimits,
  normalizeModuleList,
} from "../../src/lib/modules/entitlements";

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Informe o arquivo JSON do plano.");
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
  const plans = JSON.parse(readFileSync(file, "utf8")) as Record<
    string,
    RegularizationPlan
  >;
  const prisma = new PrismaClient();
  try {
    for (const [slug, plan] of Object.entries(plans)) {
      if (!apply) {
        const valid =
          normalizeModuleList(plan.modules) !== null &&
          normalizeLimits(plan.limits) !== null;
        console.log(
          `${slug}: ${valid ? "plano válido" : "plano INVÁLIDO"} (simulação)`,
        );
        continue;
      }
      const result = await regularizeLegacyTenant(slug, plan, prisma);
      console.log(`${slug}: ${result.ok ? result.outcome : result.reason}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
