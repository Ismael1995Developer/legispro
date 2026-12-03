-- Guia Inteligente: aprendizado contextual. Só tabelas novas (nada existente
-- muda); a imagem anterior as ignora (rollback). Separado de termos
-- obrigatórios e consentimentos legais, que têm registro próprio.

-- CreateTable
CREATE TABLE "TenantLearningState" (
    "tenantId" TEXT NOT NULL,
    "epoch" INTEGER NOT NULL DEFAULT 0,
    "resetReason" TEXT,
    "resetAt" TIMESTAMP(3),
    "lastHiringId" TEXT,
    "lastHiringAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantLearningState_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "LearningPreference" (
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningPreference_pkey" PRIMARY KEY ("tenantId","userId")
);

-- CreateTable
CREATE TABLE "LearningProgress" (
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "guideKey" TEXT NOT NULL,
    "guideVersion" INTEGER NOT NULL,
    "epoch" INTEGER NOT NULL DEFAULT 0,
    "understoodAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearningProgress_pkey" PRIMARY KEY ("tenantId","userId","guideKey","guideVersion")
);

-- CreateIndex
CREATE INDEX "LearningPreference_userId_idx" ON "LearningPreference"("userId");

-- CreateIndex
CREATE INDEX "LearningProgress_userId_idx" ON "LearningProgress"("userId");

-- AddForeignKey
ALTER TABLE "TenantLearningState" ADD CONSTRAINT "TenantLearningState_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningPreference" ADD CONSTRAINT "LearningPreference_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningPreference" ADD CONSTRAINT "LearningPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningProgress" ADD CONSTRAINT "LearningProgress_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningProgress" ADD CONSTRAINT "LearningProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
