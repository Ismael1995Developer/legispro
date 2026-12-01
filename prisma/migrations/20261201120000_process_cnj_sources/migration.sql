-- Etapa 3A: cadastro de processo pelo CNJ. Colunas novas e nulas;
-- nenhum dado existente muda.
ALTER TABLE "Process" ADD COLUMN "tribunal" TEXT;
ALTER TABLE "Process" ADD COLUMN "classe" TEXT;
ALTER TABLE "Process" ADD COLUMN "fieldSources" JSONB;
