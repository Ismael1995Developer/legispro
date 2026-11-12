-- Feature-024: a migration de pipelines da Karine (single-tenant) tornou
-- LegalActionStage.pipelineId obrigatório e trocou a unicidade (tenantId, key)
-- por (pipelineId, key), o que quebra o isolamento por tenant do Legispro.
-- Enquanto os fluxos não têm tenantId (Feature-025), as etapas do Legispro
-- ficam sem pipeline e voltam a ser únicas por (tenantId, key).
ALTER TABLE "LegalActionStage" ALTER COLUMN "pipelineId" DROP NOT NULL;

CREATE UNIQUE INDEX "LegalActionStage_tenantId_key_no_pipeline_key"
  ON "LegalActionStage"("tenantId", "key")
  WHERE "pipelineId" IS NULL;
