/**
 * Suporte dos testes de integração: cria uma etapa do Kanban de Ações DENTRO
 * do fluxo GERAL do escritório (criado se faltar). Só `*.integration.test.ts`
 * importam daqui; não é código de produção.
 */
import type { PrismaClient } from "@prisma/client";

export async function createTestStage(
  prisma: PrismaClient,
  input: {
    tenantId: string;
    key: string;
    name: string;
    sortOrder?: number;
  },
) {
  let general = await prisma.legalActionPipeline.findFirst({
    where: { tenantId: input.tenantId, key: "GERAL" },
    select: { id: true },
  });
  if (!general) {
    general = await prisma.legalActionPipeline.create({
      data: {
        tenantId: input.tenantId,
        key: "GERAL",
        name: "Geral",
        kind: "GERAL",
      },
      select: { id: true },
    });
  }
  const existing = await prisma.legalActionStage.findFirst({
    where: {
      tenantId: input.tenantId,
      pipelineId: general.id,
      key: input.key,
    },
  });
  if (existing) return existing;
  return prisma.legalActionStage.create({
    data: {
      tenantId: input.tenantId,
      pipelineId: general.id,
      key: input.key,
      name: input.name,
      sortOrder: input.sortOrder ?? 0,
    },
  });
}
