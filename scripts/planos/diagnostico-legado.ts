/**
 * A5.6 — diagnóstico dos escritórios sem plano gravado. SÓ LEITURA.
 *
 *   npx tsx scripts/planos/diagnostico-legado.ts
 *
 * Mostra, por escritório (slug), o consumo atual de usuários, processos
 * ativos, armazenamento e OABs. É o relatório para validar o impacto antes de
 * ligar `LEGISPRO_LEGACY_ENTITLEMENTS=closed`. Não imprime dado de cliente.
 */
import { PrismaClient } from "@prisma/client";
import { diagnoseLegacyTenants } from "../../src/lib/modules/legacy-regularization";

async function main() {
  const prisma = new PrismaClient();
  try {
    const rows = await diagnoseLegacyTenants(prisma);
    console.log(`Escritórios sem plano gravado: ${rows.length}`);
    for (const r of rows) {
      console.log(`${r.slug} [${r.status}] ${JSON.stringify(r.used)}`);
    }
    console.log(
      "Com a política `closed`, todos acima ficam sem criar usuário, processo ativo ou documento até a regularização; dados e consulta seguem normais.",
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
