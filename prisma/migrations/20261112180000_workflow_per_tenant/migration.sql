-- Feature-025.3: o que é DADO do escritório no workflow passa a ter `tenantId`:
-- instâncias (casos), eventos judiciais e responsáveis de caso. As DEFINIÇÕES
-- (WorkflowDefinition) continuam GLOBAIS e imutáveis: são o catálogo de modelos da
-- plataforma (trabalhista etc.), publicado pelo Master — nunca dado de cliente.
-- Tabelas vieram vazias da migration da Karine: nada a migrar.
DELETE FROM "CaseAssignment";
DELETE FROM "WorkflowEffect";
DELETE FROM "WorkflowTransition";
UPDATE "LegalAction" SET "workflowInstanceId" = NULL WHERE "workflowInstanceId" IS NOT NULL;
UPDATE "CourtPublication" SET "judicialEventId" = NULL WHERE "judicialEventId" IS NOT NULL;
DELETE FROM "JudicialEvent";
DELETE FROM "WorkflowInstance";

ALTER TABLE "WorkflowInstance" ADD COLUMN "tenantId" TEXT NOT NULL;
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- A chave de idempotência do "Abrir caso" é por escritório (não é oráculo entre eles).
DROP INDEX "WorkflowInstance_startRequestKey_key";
CREATE UNIQUE INDEX "WorkflowInstance_tenantId_startRequestKey_key"
  ON "WorkflowInstance"("tenantId", "startRequestKey");
CREATE INDEX "WorkflowInstance_tenantId_clientId_idx" ON "WorkflowInstance"("tenantId", "clientId");

ALTER TABLE "JudicialEvent" ADD COLUMN "tenantId" TEXT NOT NULL;
ALTER TABLE "JudicialEvent" ADD CONSTRAINT "JudicialEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "JudicialEvent_tenantId_status_idx" ON "JudicialEvent"("tenantId", "status");

ALTER TABLE "CaseAssignment" ADD COLUMN "tenantId" TEXT NOT NULL;
ALTER TABLE "CaseAssignment" ADD CONSTRAINT "CaseAssignment_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "CaseAssignment_tenantId_userId_idx" ON "CaseAssignment"("tenantId", "userId");
