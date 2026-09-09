/**
 * CLI EXPLÍCITA do bootstrap do Platform Master (Fase 1.3A) — NUNCA roda
 * automaticamente no boot do container (ver `docker-entrypoint.sh`, que
 * continua fazendo só `migrate deploy` + seed do blog da Karine, inalterado;
 * o compose do LegisPro em `deploy/legispro/docker-compose.yml` nem importa
 * este script). Rodar manualmente, uma vez, no ambiente que for receber o
 * primeiro Platform Master:
 *
 *   PLATFORM_MASTER_NAME="Nome Sobrenome" \
 *   PLATFORM_MASTER_EMAIL="master@exemplo.com" \
 *   PLATFORM_MASTER_PASSWORD_FILE=/run/secrets/platform_master_password \
 *   npx tsx scripts/bootstrap-platform-master.ts
 *
 * A lógica de verdade (idempotente, testada contra o banco paralelo) vive em
 * `src/lib/platform/bootstrap-master.ts` — este arquivo só lê env vars,
 * chama a função e imprime o resultado. Nunca loga senha nem hash.
 */
import { PrismaClient } from "@prisma/client";
import {
  bootstrapPlatformMaster,
  readMasterPassword,
} from "../src/lib/platform/bootstrap-master";

async function main() {
  const name = process.env.PLATFORM_MASTER_NAME?.trim();
  const email = process.env.PLATFORM_MASTER_EMAIL?.trim();
  if (!name || !email) {
    throw new Error(
      "Defina PLATFORM_MASTER_NAME e PLATFORM_MASTER_EMAIL (configuração externa — nunca hardcode).",
    );
  }
  const password = readMasterPassword();

  const prisma = new PrismaClient();
  try {
    const result = await bootstrapPlatformMaster(prisma, {
      name,
      email,
      password,
    });
    console.log(result.status);
    console.log(`PLATFORM_MASTER_USER_ID=${result.userId}`);
    if (result.status === "MASTER_CREATED") {
      console.log(
        "[bootstrap-platform-master] Coloque o id acima em PLATFORM_ADMIN_USER_IDS na infraestrutura (não é segredo).",
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: Error) => {
  console.error("[bootstrap-platform-master] Erro:", error.message);
  process.exitCode = 1;
});
