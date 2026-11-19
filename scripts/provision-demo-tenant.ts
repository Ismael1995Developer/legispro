/**
 * CLI EXPLÍCITA do escritório de DEMONSTRAÇÃO dos afiliados (Feature-047.5) —
 * nunca roda sozinha no boot. Idempotente: rodar de novo não duplica nada.
 *
 *   LEGISPRO_DEMO_TENANT_SLUG=demo-afiliados \
 *   npx tsx scripts/provision-demo-tenant.ts
 *
 * Na imagem de produção vai empacotada em `dist/provision-demo-tenant.cjs`
 * (`npm run build:demo-tenant`). Não imprime e-mail, senha nem token.
 */
import { PrismaClient } from "@prisma/client";
import { demoTenantSlug } from "../src/lib/platform/demo-config";
import { provisionDemoTenant } from "../src/lib/platform/demo-tenant";

async function main() {
  const slug = demoTenantSlug();
  if (!slug) {
    throw new Error(
      "Defina LEGISPRO_DEMO_TENANT_SLUG (letras minúsculas, números e hífen).",
    );
  }
  const prisma = new PrismaClient();
  try {
    const result = await provisionDemoTenant(prisma, {
      slug,
      name: process.env.LEGISPRO_DEMO_TENANT_NAME?.trim() || undefined,
    });
    if (result.status !== "PROVISIONED") {
      console.error(result.status);
      process.exitCode = 1;
      return;
    }
    console.log("PROVISIONED");
    console.log(
      `escritório: ${slug} (${result.tenantCreated ? "criado" : "já existia"})`,
    );
    console.log(
      `dados fictícios: ${result.sampleDataCreated ? "criados" : "já existiam"}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "falha");
  process.exit(1);
});
