-- Feature-025.4: publicações (SIJ), sugestões de etapa, execuções de sincronização
-- e valores do processo passam a ser POR escritório. As tabelas vieram vazias da
-- migration da Karine (instância de um só escritório); aqui entram `tenantId`,
-- unicidade por escritório e "uma sincronização por vez" POR escritório.

-- Tabelas novas e vazias: nada a migrar. Se por acaso houver linha sem
-- escritório, ela é removida (nunca existiu consumo em produção).
DELETE FROM "ProcessValue";
DELETE FROM "PublicationSuggestion";
DELETE FROM "CourtPublication";
DELETE FROM "IntegrationSyncRun";

-- CourtPublication
ALTER TABLE "CourtPublication" ADD COLUMN "tenantId" TEXT NOT NULL;
ALTER TABLE "CourtPublication" ADD CONSTRAINT "CourtPublication_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP INDEX "CourtPublication_provider_externalId_key";
CREATE UNIQUE INDEX "CourtPublication_tenantId_provider_externalId_key"
  ON "CourtPublication"("tenantId", "provider", "externalId");
DROP INDEX "CourtPublication_status_availableAt_idx";
CREATE INDEX "CourtPublication_tenantId_status_availableAt_idx"
  ON "CourtPublication"("tenantId", "status", "availableAt");

-- PublicationSuggestion
ALTER TABLE "PublicationSuggestion" ADD COLUMN "tenantId" TEXT NOT NULL;
ALTER TABLE "PublicationSuggestion" ADD CONSTRAINT "PublicationSuggestion_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "PublicationSuggestion_tenantId_status_idx"
  ON "PublicationSuggestion"("tenantId", "status");

-- IntegrationSyncRun (uma execução RUNNING por escritório e provedor)
ALTER TABLE "IntegrationSyncRun" ADD COLUMN "tenantId" TEXT NOT NULL;
ALTER TABLE "IntegrationSyncRun" ADD CONSTRAINT "IntegrationSyncRun_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP INDEX IF EXISTS "IntegrationSyncRun_one_running_per_provider";
CREATE UNIQUE INDEX "IntegrationSyncRun_one_running_per_tenant_provider"
  ON "IntegrationSyncRun"("tenantId", "provider") WHERE "status" = 'RUNNING';
DROP INDEX "IntegrationSyncRun_provider_startedAt_idx";
CREATE INDEX "IntegrationSyncRun_tenantId_provider_startedAt_idx"
  ON "IntegrationSyncRun"("tenantId", "provider", "startedAt");

-- ProcessValue
ALTER TABLE "ProcessValue" ADD COLUMN "tenantId" TEXT NOT NULL;
ALTER TABLE "ProcessValue" ADD CONSTRAINT "ProcessValue_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "ProcessValue_tenantId_processId_status_idx"
  ON "ProcessValue"("tenantId", "processId", "status");
