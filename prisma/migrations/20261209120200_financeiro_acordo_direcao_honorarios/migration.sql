-- Financeiro 2027 — Fase 5: direção e entrada do acordo; honorários
-- independentes do processo e novas modalidades.
-- Regras: src/lib/acordos/direction.ts, src/lib/acordos/plan.ts e
-- src/lib/processos/fee-rules.ts.
--
-- Migration SOMENTE ADITIVA. Todo acordo existente fica `receber` (o
-- comportamento de sempre); nenhuma parcela muda. `FeeConfiguration.processId`
-- passa a aceitar nulo só para honorários novos ligados ao cliente — as linhas
-- atuais continuam com processo. Reconciliar antes e depois
-- (scripts/financeiro-reconciliar.ts).
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não
-- expressa (Prisma não faz diff de CHECK, então não gera drift).

-- AlterTable
ALTER TABLE "FeeConfiguration" ADD COLUMN     "clientId" INTEGER,
ADD COLUMN     "contractId" INTEGER,
ADD COLUMN     "estimatedHours" DECIMAL(8,2),
ADD COLUMN     "hourlyRate" DECIMAL(14,2),
ADD COLUMN     "isContingent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stageLabel" TEXT,
ADD COLUMN     "successBase" TEXT,
ADD COLUMN     "successBaseAmount" DECIMAL(14,2),
ADD COLUMN     "tenantId" TEXT,
ALTER COLUMN "processId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Agreement" ADD COLUMN     "direction" TEXT NOT NULL DEFAULT 'receber';

-- AlterTable
ALTER TABLE "AgreementInstallment" ADD COLUMN     "isDownPayment" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "FeeConfiguration_tenantId_clientId_idx" ON "FeeConfiguration"("tenantId", "clientId");

-- AddForeignKey
ALTER TABLE "FeeConfiguration" ADD CONSTRAINT "FeeConfiguration_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeConfiguration" ADD CONSTRAINT "FeeConfiguration_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeConfiguration" ADD CONSTRAINT "FeeConfiguration_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ===================== SQL MANUAL =====================
ALTER TABLE "Agreement" ADD CONSTRAINT "Agreement_direction_check"
  CHECK ("direction" IN ('receber', 'pagar', 'sem_impacto'));
-- Honorário sempre ancorado: no processo (como sempre) ou no cliente.
ALTER TABLE "FeeConfiguration" ADD CONSTRAINT "FeeConfiguration_anchor_check"
  CHECK ("processId" IS NOT NULL OR ("clientId" IS NOT NULL AND "tenantId" IS NOT NULL));
-- NOT VALID: vale para toda escrita nova sem reprovar linha antiga com valor
-- fora da lista (validar depois com VALIDATE CONSTRAINT, após conferir).
ALTER TABLE "FeeConfiguration" ADD CONSTRAINT "FeeConfiguration_kind_check"
  CHECK ("kind" IN ('percentual', 'fixo', 'recorrente', 'hora', 'etapa', 'exito', 'mista')) NOT VALID;
ALTER TABLE "FeeConfiguration" ADD CONSTRAINT "FeeConfiguration_successBase_check"
  CHECK ("successBase" IS NULL OR "successBase" IN ('causa', 'condenacao', 'acordo', 'proveito', 'manual'));
ALTER TABLE "FeeConfiguration" ADD CONSTRAINT "FeeConfiguration_hourly_check"
  CHECK (("hourlyRate" IS NULL OR "hourlyRate" > 0) AND ("estimatedHours" IS NULL OR "estimatedHours" > 0));
