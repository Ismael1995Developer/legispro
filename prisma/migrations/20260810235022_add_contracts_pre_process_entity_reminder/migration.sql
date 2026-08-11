-- AlterTable
ALTER TABLE "LegalAction" ADD COLUMN     "contractId" INTEGER;

-- AlterTable
ALTER TABLE "Process" ADD COLUMN     "contractId" INTEGER,
ALTER COLUMN "processNumber" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Contract" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "area" TEXT NOT NULL,
    "description" TEXT,
    "opposingParty" TEXT,
    "claimValue" DECIMAL(14,2),
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "responsibleLawyerId" INTEGER,
    "signedAt" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EntityReminder" (
    "id" SERIAL NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assignedUserId" INTEGER,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "snoozedUntil" TIMESTAMP(3),
    "lastShownAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" INTEGER,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EntityReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Contract_clientId_idx" ON "Contract"("clientId");

-- CreateIndex
CREATE INDEX "Contract_signedAt_idx" ON "Contract"("signedAt");

-- CreateIndex
CREATE INDEX "EntityReminder_targetType_targetId_idx" ON "EntityReminder"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "EntityReminder_assignedUserId_status_dueAt_idx" ON "EntityReminder"("assignedUserId", "status", "dueAt");

-- CreateIndex
CREATE INDEX "EntityReminder_status_dueAt_idx" ON "EntityReminder"("status", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "LegalAction_contractId_key" ON "LegalAction"("contractId");

-- CreateIndex
CREATE UNIQUE INDEX "Process_contractId_key" ON "Process"("contractId");

-- AddForeignKey
ALTER TABLE "Process" ADD CONSTRAINT "Process_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_responsibleLawyerId_fkey" FOREIGN KEY ("responsibleLawyerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityReminder" ADD CONSTRAINT "EntityReminder_assignedUserId_fkey" FOREIGN KEY ("assignedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityReminder" ADD CONSTRAINT "EntityReminder_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityReminder" ADD CONSTRAINT "EntityReminder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAction" ADD CONSTRAINT "LegalAction_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Nova etapa idempotente do Kanban de Ações — nasce entre "Nova" (10) e
-- "Análise" (20). Ação automática de contrato assinado (ver
-- src/lib/contracts/repository.ts) entra direto aqui.
INSERT INTO "LegalActionStage" ("key", "name", "color", "sortOrder", "updatedAt") VALUES
  ('PROTOCOLAR_INICIAL', 'Protocolar inicial', 'rose', 15, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
