/**
 * PR 1A — backfill do RBAC por escritório (`TenantMembership`).
 * Regras e ordem de deploy: docs/legispro/RBAC_POR_ESCRITORIO.md.
 *
 *   npx tsx scripts/organizacao/backfill-rbac-vinculos.ts            # só planeja e confere
 *   npx tsx scripts/organizacao/backfill-rbac-vinculos.ts --aplicar  # grava
 *   ... --escritorio=<tenantId>[,<tenantId>]                          # só esses escritórios
 *
 * Idempotente: só preenche vínculo `PENDING`; nunca sobrescreve o que a
 * aplicação já gravou. Vínculo ambíguo vira `REVIEW` (restrito até revisão
 * de um administrador do escritório). Fora de banco local, exige
 * `--confirmar=<nome do banco>` (a execução em produção é da FORGE).
 * Imprime só ids e contagens, nunca nome, e-mail ou dado de cliente.
 */
import { PrismaClient } from "@prisma/client";
import { isLocalScriptDatabase } from "../../src/lib/test-support/script-database-guard";
import {
  applyMembershipRbacBackfill,
  checkMembershipRbacIntegrity,
  planMembershipRbacBackfill,
} from "../../src/lib/permissions/membership-backfill";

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

  const only = args
    .find((a) => a.startsWith("--escritorio="))
    ?.split("=")[1]
    ?.split(",")
    .filter(Boolean);
  const scope = only?.length ? { tenantIds: only } : {};

  const prisma = new PrismaClient();
  try {
    const plans = await planMembershipRbacBackfill(prisma, scope);
    const summary = new Map<string, number>();
    for (const plan of plans) {
      const key = `${plan.tenantId}|${plan.status}|${plan.reason ?? "-"}`;
      summary.set(key, (summary.get(key) ?? 0) + 1);
    }
    for (const [key, count] of summary) {
      const [tenantId, status, reason] = key.split("|");
      console.log(
        JSON.stringify({ event: "PLAN", tenantId, status, reason, count }),
      );
    }
    // Vínculos que vão para revisão: só ids, para o administrador revisar.
    for (const plan of plans.filter((p) => p.status === "REVIEW")) {
      console.log(
        JSON.stringify({
          event: "REVIEW",
          membershipId: plan.membershipId,
          tenantId: plan.tenantId,
          userId: plan.userId,
          reason: plan.reason,
        }),
      );
    }

    if (apply) {
      const applied = await applyMembershipRbacBackfill(prisma, plans);
      console.log(JSON.stringify({ event: "APPLIED", ...applied }));
    }

    const integrity = await checkMembershipRbacIntegrity(prisma, scope);
    console.log(JSON.stringify({ event: "INTEGRITY", ...integrity }));
    console.log(
      JSON.stringify({ event: "DONE", apply, planned: plans.length }),
    );
    if (apply && !integrity.ok) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
