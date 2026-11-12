-- Feature-025.1: etapas do Kanban voltam a exigir pipeline, agora com fluxos POR
-- escritório. Ordem (nada é apagado de quem tem ação):
--  1. etapas-modelo da Karine (pipelines sem escritório, exceto o GERAL) sem
--     nenhuma ação apontando para elas são removidas (eram só sementes);
--  2. cada escritório com etapa solta (sem pipeline) ou presa ao pipeline-modelo
--     ganha o próprio pipeline GERAL e as etapas passam para ele;
--  3. etapa sem escritório e sem pipeline fica no GERAL-modelo (inalcançável);
--  4. pipelineId vira obrigatório e o índice parcial provisório sai.

-- 1. sementes de área do modelo, não usadas
DELETE FROM "LegalActionStage" s
 USING "LegalActionPipeline" p
 WHERE s."pipelineId" = p.id
   AND p."tenantId" IS NULL
   AND p."key" <> 'GERAL'
   AND NOT EXISTS (SELECT 1 FROM "LegalAction" a WHERE a."stageId" = s.id)
   AND NOT EXISTS (SELECT 1 FROM "LegalActionStageHistory" h WHERE h."fromStageId" = s.id OR h."toStageId" = s.id);

-- 2. GERAL por escritório
INSERT INTO "LegalActionPipeline" ("tenantId", "key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
SELECT DISTINCT s."tenantId", 'GERAL', 'Geral', NULL, 'GERAL', 0, true, false, CURRENT_TIMESTAMP
  FROM "LegalActionStage" s
  LEFT JOIN "LegalActionPipeline" p ON p.id = s."pipelineId"
 WHERE s."tenantId" IS NOT NULL
   AND (s."pipelineId" IS NULL OR p."tenantId" IS DISTINCT FROM s."tenantId")
ON CONFLICT ("tenantId", "key") DO NOTHING;

UPDATE "LegalActionStage" s
   SET "pipelineId" = g.id
  FROM "LegalActionPipeline" g
 WHERE g."tenantId" = s."tenantId"
   AND g."key" = 'GERAL'
   AND s."tenantId" IS NOT NULL
   AND (s."pipelineId" IS NULL
        OR NOT EXISTS (SELECT 1 FROM "LegalActionPipeline" p
                        WHERE p.id = s."pipelineId" AND p."tenantId" = s."tenantId"));

UPDATE "LegalActionStage" s
   SET "isClosing" = true
  FROM "LegalActionPipeline" g
 WHERE s."pipelineId" = g.id AND g."key" = 'GERAL' AND s."key" = 'CONCLUIDA';

-- 3. resto sem escritório: pipeline-modelo GERAL (criado se faltar)
INSERT INTO "LegalActionPipeline" ("tenantId", "key", "name", "area", "kind", "sortOrder", "active", "isDefaultForArea", "updatedAt")
SELECT NULL, 'GERAL', 'Geral', NULL, 'GERAL', 0, true, false, CURRENT_TIMESTAMP
 WHERE NOT EXISTS (SELECT 1 FROM "LegalActionPipeline" WHERE "tenantId" IS NULL AND "key" = 'GERAL');

UPDATE "LegalActionStage"
   SET "pipelineId" = (SELECT id FROM "LegalActionPipeline" WHERE "tenantId" IS NULL AND "key" = 'GERAL' ORDER BY id LIMIT 1)
 WHERE "pipelineId" IS NULL;

-- 4. obrigatório
DROP INDEX IF EXISTS "LegalActionStage_tenantId_key_no_pipeline_key";
ALTER TABLE "LegalActionStage" ALTER COLUMN "pipelineId" SET NOT NULL;
