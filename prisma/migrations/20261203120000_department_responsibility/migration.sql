-- A5.1A: departamento principal e departamento responsável de clientes e
-- processos. Só colunas novas e nulas (ou com padrão), índices e CHECKs:
-- nenhum dado existente muda e a imagem anterior continua funcionando
-- (rollback). O preenchimento é o backfill idempotente
-- (scripts/backfill-departamentos.ts), rodado à parte.

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "departmentId" INTEGER,
ADD COLUMN     "departmentSource" TEXT;

-- AlterTable
ALTER TABLE "Department" ADD COLUMN     "isPrimary" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Process" ADD COLUMN     "departmentId" INTEGER,
ADD COLUMN     "departmentSource" TEXT;

-- CreateIndex
CREATE INDEX "Client_tenantId_departmentId_idx" ON "Client"("tenantId", "departmentId");

-- CreateIndex
CREATE INDEX "Process_tenantId_departmentId_idx" ON "Process"("tenantId", "departmentId");

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Process" ADD CONSTRAINT "Process_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- No máximo UM departamento principal por escritório (o mínimo de um é
-- garantido pela aplicação e pelo backfill).
CREATE UNIQUE INDEX "Department_one_primary_per_tenant"
  ON "Department"("tenantId") WHERE "isPrimary";

-- Origem do departamento responsável (colunas novas: nenhum valor existente).
ALTER TABLE "Client" ADD CONSTRAINT "Client_departmentSource_check"
  CHECK ("departmentSource" IS NULL OR "departmentSource" IN ('MANUAL', 'RESPONSAVEL', 'PRINCIPAL'));
ALTER TABLE "Process" ADD CONSTRAINT "Process_departmentSource_check"
  CHECK ("departmentSource" IS NULL OR "departmentSource" IN ('MANUAL', 'RESPONSAVEL', 'PRINCIPAL'));
