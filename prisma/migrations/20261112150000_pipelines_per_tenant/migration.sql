-- Feature-025.1: fluxos (pipelines) passam a ser POR escritório.
-- A migration da Karine (single-tenant) criou `key` único global e "um padrão por
-- área" global. Aqui entram `tenantId` (anulável: as linhas-modelo seguem nulas),
-- unicidade por (tenantId, key) e um padrão por área POR escritório.
ALTER TABLE "LegalActionPipeline" ADD COLUMN "tenantId" TEXT;

ALTER TABLE "LegalActionPipeline" ADD CONSTRAINT "LegalActionPipeline_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP INDEX "LegalActionPipeline_key_key";
CREATE UNIQUE INDEX "LegalActionPipeline_tenantId_key_key" ON "LegalActionPipeline"("tenantId", "key");

DROP INDEX "LegalActionPipeline_active_sortOrder_idx";
CREATE INDEX "LegalActionPipeline_tenantId_active_sortOrder_idx"
  ON "LegalActionPipeline"("tenantId", "active", "sortOrder");

-- No máximo um pipeline padrão (ativo) por área e por escritório.
DROP INDEX "LegalActionPipeline_one_default_per_area";
CREATE UNIQUE INDEX "LegalActionPipeline_one_default_per_area"
  ON "LegalActionPipeline"("tenantId", "area") WHERE "isDefaultForArea" = true AND "active" = true;
