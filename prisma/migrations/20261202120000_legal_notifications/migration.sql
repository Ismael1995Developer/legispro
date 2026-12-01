-- Etapa 3C (A5): notificações jurídicas na Central de notificações.
-- Duas tabelas novas e vazias; nenhuma tabela existente muda.

-- CreateTable
CREATE TABLE "LegalNotification" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "processId" INTEGER,
    "discoveryId" INTEGER,
    "publicationId" INTEGER,
    "sensitive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "LegalNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalNotificationPreference" (
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalNotificationPreference_pkey" PRIMARY KEY ("tenantId","userId","category")
);

-- CreateIndex
CREATE INDEX "LegalNotification_tenantId_userId_archivedAt_createdAt_idx" ON "LegalNotification"("tenantId", "userId", "archivedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LegalNotification_tenantId_userId_type_sourceKey_key" ON "LegalNotification"("tenantId", "userId", "type", "sourceKey");

-- CreateIndex
CREATE INDEX "LegalNotificationPreference_userId_idx" ON "LegalNotificationPreference"("userId");

-- AddForeignKey
ALTER TABLE "LegalNotification" ADD CONSTRAINT "LegalNotification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalNotification" ADD CONSTRAINT "LegalNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalNotificationPreference" ADD CONSTRAINT "LegalNotificationPreference_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalNotificationPreference" ADD CONSTRAINT "LegalNotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- CHECKs que o DSL do Prisma não expressa (tabelas novas: nenhum pode falhar).
ALTER TABLE "LegalNotification" ADD CONSTRAINT "LegalNotification_category_check"
  CHECK ("category" IN ('PROCESSOS', 'PUBLICACOES', 'MONITORAMENTO'));
ALTER TABLE "LegalNotification" ADD CONSTRAINT "LegalNotification_type_check"
  CHECK ("type" IN ('PROCESSO_IDENTIFICADO', 'PUBLICACAO_NOVA', 'MONITORAMENTO_ATIVADO', 'MONITORAMENTO_FALHA'));
ALTER TABLE "LegalNotification" ADD CONSTRAINT "LegalNotification_sourceKey_check"
  CHECK (length("sourceKey") BETWEEN 1 AND 120);
ALTER TABLE "LegalNotificationPreference" ADD CONSTRAINT "LegalNotificationPreference_category_check"
  CHECK ("category" IN ('PROCESSOS', 'PUBLICACOES', 'MONITORAMENTO'));
