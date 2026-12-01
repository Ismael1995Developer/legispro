-- Etapa 3B (A4): processos identificados nas comunicações já recebidas.
-- Tabela nova e vazia; nenhuma tabela existente muda.

-- CreateTable
CREATE TABLE "ProcessDiscovery" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "processNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDENTE',
    "source" TEXT NOT NULL DEFAULT 'MONITORAMENTO',
    "provider" TEXT NOT NULL,
    "communications" INTEGER NOT NULL DEFAULT 0,
    "tribunal" TEXT,
    "classe" TEXT,
    "hasSigilosa" BOOLEAN NOT NULL DEFAULT false,
    "lastAvailableAt" TIMESTAMP(3),
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processId" INTEGER,
    "decidedById" INTEGER,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessDiscovery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProcessDiscovery_tenantId_status_lastSeenAt_idx" ON "ProcessDiscovery"("tenantId", "status", "lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessDiscovery_tenantId_processNumber_key" ON "ProcessDiscovery"("tenantId", "processNumber");

-- AddForeignKey
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- CHECKs que o DSL do Prisma não expressa (tabela nova: nenhum pode falhar).
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_status_check"
  CHECK ("status" IN ('PENDENTE', 'CADASTRADO', 'IGNORADO'));
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_processNumber_check"
  CHECK ("processNumber" ~ '^[0-9]{20}$');
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_communications_check"
  CHECK ("communications" >= 0);
