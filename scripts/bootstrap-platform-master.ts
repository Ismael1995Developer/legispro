/**
 * CLI EXPLÍCITA do bootstrap do Platform Master (Fase 1.3A/1.3B) — NUNCA
 * roda automaticamente no boot do container. No runtime isolado do
 * LegisPro (`deploy/legispro/docker-compose.yml`), este arquivo é
 * empacotado em `dist/bootstrap-platform-master.cjs` (ver
 * `package.json`'s `build:bootstrap` e o `Dockerfile`) e executado só pelo
 * serviço one-shot `bootstrap_master`, nunca por `up -d` automático. Rodar
 * manualmente, uma vez, no ambiente que for receber o primeiro Master:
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

    // Fase 1.3B (SECURITY-1) — MASTER_EMAIL_CONFLICT é HARD FAIL: nunca
    // imprime PLATFORM_MASTER_USER_ID (o `result` nem tem esse campo neste
    // caso — impossível vazar por engano), sai com código != 0, e não faz
    // NENHUMA correção automática (não cria membership, não promove
    // usuário, não mexe em senha/role/tenant).
    if (result.status === "MASTER_EMAIL_CONFLICT") {
      console.error("MASTER_EMAIL_CONFLICT");
      console.error(
        "[bootstrap-platform-master] Já existe um usuário com este e-mail, mas sem uma membership 'owner' ATIVA em leadforge-platform. Nenhuma alteração foi feita — verifique manualmente (usuário de outro contexto? membership nunca criada? revogada? role diferente de owner?) antes de tentar de novo.",
      );
      process.exitCode = 1;
      return;
    }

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
