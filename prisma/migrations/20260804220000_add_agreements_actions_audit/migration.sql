-- AlterTable
ALTER TABLE "FinancialEntry"
ADD COLUMN "paidAmount" DOUBLE PRECISION,
ADD COLUMN "canceledAt" TIMESTAMP(3);

-- A exclusão de cliente não pode apagar processos por cascata.
ALTER TABLE "Process" DROP CONSTRAINT "Process_clientId_fkey";
ALTER TABLE "Process" ADD CONSTRAINT "Process_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "Agreement" (
    "id" SERIAL NOT NULL,
    "agreementNumber" TEXT,
    "type" TEXT NOT NULL,
    "notes" TEXT,
    "clientId" INTEGER NOT NULL,
    "processId" INTEGER,
    "responsibleId" INTEGER,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Agreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementInstallment" (
    "id" SERIAL NOT NULL,
    "agreementId" INTEGER NOT NULL,
    "financialEntryId" INTEGER NOT NULL,
    "installmentNumber" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AgreementInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalActionStage" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'gray',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LegalActionStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalAction" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "contractSignedAt" TIMESTAMP(3),
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "dueDate" TIMESTAMP(3),
    "description" TEXT,
    "notes" TEXT,
    "clientId" INTEGER NOT NULL,
    "processId" INTEGER,
    "responsibleId" INTEGER,
    "stageId" INTEGER NOT NULL,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LegalAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalActionChecklistItem" (
    "id" SERIAL NOT NULL,
    "actionId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LegalActionChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalActionStageHistory" (
    "id" SERIAL NOT NULL,
    "actionId" INTEGER NOT NULL,
    "fromStageId" INTEGER,
    "toStageId" INTEGER NOT NULL,
    "changedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LegalActionStageHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "actorId" INTEGER,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "changes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable (relação implícita entre ações e documentos já gerados)
CREATE TABLE "_LegalActionDocuments" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,
    CONSTRAINT "_LegalActionDocuments_AB_pkey" PRIMARY KEY ("A", "B")
);

-- CreateIndex
CREATE INDEX "FinancialEntry_canceledAt_idx" ON "FinancialEntry"("canceledAt");
CREATE INDEX "Agreement_clientId_idx" ON "Agreement"("clientId");
CREATE INDEX "Agreement_processId_idx" ON "Agreement"("processId");
CREATE INDEX "Agreement_responsibleId_idx" ON "Agreement"("responsibleId");
CREATE INDEX "Agreement_type_createdAt_idx" ON "Agreement"("type", "createdAt");
CREATE INDEX "Agreement_agreementNumber_idx" ON "Agreement"("agreementNumber");
CREATE UNIQUE INDEX "AgreementInstallment_financialEntryId_key" ON "AgreementInstallment"("financialEntryId");
CREATE UNIQUE INDEX "AgreementInstallment_agreementId_installmentNumber_key" ON "AgreementInstallment"("agreementId", "installmentNumber");
CREATE INDEX "AgreementInstallment_agreementId_idx" ON "AgreementInstallment"("agreementId");
CREATE UNIQUE INDEX "LegalActionStage_key_key" ON "LegalActionStage"("key");
CREATE INDEX "LegalActionStage_active_sortOrder_idx" ON "LegalActionStage"("active", "sortOrder");
CREATE INDEX "LegalAction_clientId_idx" ON "LegalAction"("clientId");
CREATE INDEX "LegalAction_processId_idx" ON "LegalAction"("processId");
CREATE INDEX "LegalAction_responsibleId_idx" ON "LegalAction"("responsibleId");
CREATE INDEX "LegalAction_stageId_dueDate_idx" ON "LegalAction"("stageId", "dueDate");
CREATE INDEX "LegalAction_priority_idx" ON "LegalAction"("priority");
CREATE INDEX "LegalActionChecklistItem_actionId_position_idx" ON "LegalActionChecklistItem"("actionId", "position");
CREATE INDEX "LegalActionStageHistory_actionId_createdAt_idx" ON "LegalActionStageHistory"("actionId", "createdAt");
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx" ON "AuditLog"("entityType", "entityId", "createdAt");
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");
CREATE INDEX "_LegalActionDocuments_B_index" ON "_LegalActionDocuments"("B");

-- AddForeignKey
ALTER TABLE "Agreement" ADD CONSTRAINT "Agreement_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Agreement" ADD CONSTRAINT "Agreement_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Agreement" ADD CONSTRAINT "Agreement_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Agreement" ADD CONSTRAINT "Agreement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AgreementInstallment" ADD CONSTRAINT "AgreementInstallment_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "Agreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgreementInstallment" ADD CONSTRAINT "AgreementInstallment_financialEntryId_fkey" FOREIGN KEY ("financialEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LegalAction" ADD CONSTRAINT "LegalAction_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LegalAction" ADD CONSTRAINT "LegalAction_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LegalAction" ADD CONSTRAINT "LegalAction_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LegalAction" ADD CONSTRAINT "LegalAction_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "LegalActionStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LegalAction" ADD CONSTRAINT "LegalAction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LegalActionChecklistItem" ADD CONSTRAINT "LegalActionChecklistItem_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "LegalAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LegalActionStageHistory" ADD CONSTRAINT "LegalActionStageHistory_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "LegalAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LegalActionStageHistory" ADD CONSTRAINT "LegalActionStageHistory_fromStageId_fkey" FOREIGN KEY ("fromStageId") REFERENCES "LegalActionStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LegalActionStageHistory" ADD CONSTRAINT "LegalActionStageHistory_toStageId_fkey" FOREIGN KEY ("toStageId") REFERENCES "LegalActionStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LegalActionStageHistory" ADD CONSTRAINT "LegalActionStageHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "_LegalActionDocuments" ADD CONSTRAINT "_LegalActionDocuments_A_fkey" FOREIGN KEY ("A") REFERENCES "GeneratedDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_LegalActionDocuments" ADD CONSTRAINT "_LegalActionDocuments_B_fkey" FOREIGN KEY ("B") REFERENCES "LegalAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Etapas iniciais idempotentes do Kanban.
INSERT INTO "LegalActionStage" ("key", "name", "color", "sortOrder", "updatedAt") VALUES
  ('NOVA', 'Nova', 'slate', 10, CURRENT_TIMESTAMP),
  ('ANALISE', 'Análise', 'blue', 20, CURRENT_TIMESTAMP),
  ('DOCUMENTOS_PENDENTES', 'Documentos pendentes', 'amber', 30, CURRENT_TIMESTAMP),
  ('EM_PREPARACAO', 'Em preparação', 'violet', 40, CURRENT_TIMESTAMP),
  ('PROTOCOLADA', 'Protocolada', 'indigo', 50, CURRENT_TIMESTAMP),
  ('EM_ANDAMENTO', 'Em andamento', 'cyan', 60, CURRENT_TIMESTAMP),
  ('AGUARDANDO_CLIENTE', 'Aguardando cliente', 'orange', 70, CURRENT_TIMESTAMP),
  ('CONCLUIDA', 'Concluída', 'green', 80, CURRENT_TIMESTAMP),
  ('CANCELADA', 'Cancelada', 'red', 90, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
