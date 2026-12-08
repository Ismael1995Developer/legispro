/**
 * PR 1A — backfill do RBAC por escritório (`TenantMembership`).
 * Regras e ordem de deploy: docs/legispro/RBAC_POR_ESCRITORIO.md.
 *
 *   npx tsx scripts/organizacao/backfill-rbac-vinculos.ts            # só planeja e confere
 *   npx tsx scripts/organizacao/backfill-rbac-vinculos.ts --aplicar  # grava
 *   ... --escritorio=<tenantId>[,<tenantId>]                          # só esses escritórios
 *
 * Na imagem de produção (hotfix): `dist/backfill-rbac-vinculos.cjs`, rodado
 * com `docker exec` no container da aplicação, sem reiniciar nada — ver
 * docs/legispro/DEPLOYMENT_VPS.md.
 *
 * - Sem `--aplicar` não grava nada (padrão).
 * - Fora de banco local, gravar exige `--confirmar=<nome do banco>` (a
 *   execução em produção é da FORGE).
 * - Idempotente: só preenche vínculo `PENDING`; nunca sobrescreve o que a
 *   aplicação já gravou. Vínculo ambíguo vira `REVIEW`.
 * - Confere o ambiente antes (URL, banco, migration do hotfix aplicada) e
 *   imprime a conferência de integridade ANTES e DEPOIS de gravar.
 * - Imprime só ids, códigos e contagens: nunca nome, e-mail, dado de cliente
 *   ou credencial (erros passam por `sanitizeForLog`).
 */
import { PrismaClient } from "@prisma/client";
import { isLocalScriptDatabase } from "../../src/lib/test-support/script-database-guard";
import {
  applyMembershipRbacBackfill,
  planMembershipRbacBackfill,
} from "../../src/lib/permissions/membership-backfill";
import { auditMembershipRbac } from "../../src/lib/permissions/membership-audit";
import {
  parseBackfillArgs,
  sanitizeForLog,
} from "../../src/lib/permissions/backfill-log";

/** Migration que precisa estar aplicada (FK SET NULL + triggers). */
const REQUIRED_MIGRATION = "20261208120000_membership_rbac_hotfix";

const log = (event: string, data: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ event, ...data }));

async function main() {
  const { apply, confirmed, tenantIds } = parseBackfillArgs(
    process.argv.slice(2),
  );

  // --- ambiente (a URL nunca é impressa)
  const url = process.env.DATABASE_URL ?? "";
  let database = "";
  let protocol = "";
  try {
    const parsed = new URL(url);
    protocol = parsed.protocol;
    database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  } catch {
    // tratado abaixo
  }
  if (!database || !/^postgres(ql)?:$/.test(protocol)) {
    throw new Error(
      "DATABASE_URL ausente ou inválida (esperado postgresql://).",
    );
  }
  const local = isLocalScriptDatabase(url);
  log("ENV", {
    database,
    local,
    nodeEnv: process.env.NODE_ENV ?? null,
    mode: apply ? "APLICAR" : "SIMULACAO",
    tenantIds: tenantIds ?? "todos",
  });
  if (apply && !local && confirmed !== database) {
    throw new Error(
      `Banco não local. Para gravar, repita com --confirmar=${database} (só com autorização da FORGE).`,
    );
  }
  const scope = tenantIds ? { tenantIds } : {};

  const prisma = new PrismaClient();
  try {
    const migration = await prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM "_prisma_migrations"
        WHERE "migration_name" = ${REQUIRED_MIGRATION}
          AND "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL
      ) AS ok`;
    if (!migration[0]?.ok) {
      throw new Error(
        `A migration ${REQUIRED_MIGRATION} não está aplicada neste banco. Rode as migrations antes do backfill.`,
      );
    }

    log("INTEGRITY_BEFORE", { ...(await auditMembershipRbac(prisma, scope)) });

    const plans = await planMembershipRbacBackfill(prisma, scope);
    const summary = new Map<string, number>();
    for (const plan of plans) {
      const key = `${plan.tenantId}|${plan.status}|${plan.reason ?? "-"}`;
      summary.set(key, (summary.get(key) ?? 0) + 1);
    }
    for (const [key, count] of summary) {
      const [tenantId, status, reason] = key.split("|");
      log("PLAN", { tenantId, status, reason, count });
    }
    // Vínculos que vão para revisão: só ids, para o administrador revisar.
    for (const plan of plans.filter((p) => p.status === "REVIEW")) {
      log("REVIEW", {
        membershipId: plan.membershipId,
        tenantId: plan.tenantId,
        userId: plan.userId,
        reason: plan.reason,
      });
    }

    if (apply) {
      const applied = await applyMembershipRbacBackfill(prisma, plans);
      log("APPLIED", { ...applied });
    }

    const after = await auditMembershipRbac(prisma, scope);
    log(apply ? "INTEGRITY_AFTER" : "INTEGRITY", { ...after });
    log("DONE", { apply, planned: plans.length, ok: after.ok });
    if (apply && !after.ok) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    JSON.stringify({ event: "ERROR", message: sanitizeForLog(message) }),
  );
  process.exit(1);
});
