-- A5.1B: distribuição por OAB (departamento de destino e responsável padrão)
-- e o destino gravado em comunicações e sugestões. Só colunas novas e nulas
-- (ou com padrão), índices e CHECKs: nenhum dado existente muda e a imagem
-- anterior continua funcionando. Registros antigos ficam sem distribuição
-- até o backfill (scripts/organizacao/backfill-distribuicao.ts).

-- AlterTable
ALTER TABLE "CourtPublication" ADD COLUMN     "departmentId" INTEGER,
ADD COLUMN     "responsibleUserId" INTEGER,
ADD COLUMN     "routing" TEXT;

-- AlterTable
ALTER TABLE "MonitoredOab" ADD COLUMN     "defaultResponsibleId" INTEGER,
ADD COLUMN     "departmentId" INTEGER,
ADD COLUMN     "usePrimaryFallback" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "ProcessDiscovery" ADD COLUMN     "departmentId" INTEGER,
ADD COLUMN     "responsibleUserId" INTEGER,
ADD COLUMN     "routing" TEXT;

-- CreateIndex
CREATE INDEX "CourtPublication_tenantId_departmentId_idx" ON "CourtPublication"("tenantId", "departmentId");

-- CreateIndex
CREATE INDEX "ProcessDiscovery_tenantId_departmentId_idx" ON "ProcessDiscovery"("tenantId", "departmentId");

-- AddForeignKey
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonitoredOab" ADD CONSTRAINT "MonitoredOab_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonitoredOab" ADD CONSTRAINT "MonitoredOab_defaultResponsibleId_fkey" FOREIGN KEY ("defaultResponsibleId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Destino da distribuição (colunas novas: nenhum valor existente).
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_routing_check"
  CHECK ("routing" IS NULL OR "routing" IN ('OAB', 'REVISAO'));
ALTER TABLE "ProcessDiscovery" ADD CONSTRAINT "ProcessDiscovery_routing_check"
  CHECK ("routing" IS NULL OR "routing" IN ('OAB', 'REVISAO', 'MANUAL'));
