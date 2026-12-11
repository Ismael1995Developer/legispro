-- Financeiro 2027 — Fase 6: sócios, pró-labore com encargos separados,
-- distribuição de lucros e configuração de reservas.
-- Regras: src/lib/socios/rules.ts e src/lib/socios/service.ts.
--
-- Migration SOMENTE ADITIVA: só tabelas novas. Nenhuma coluna de
-- FinancialEntry muda — os vínculos ficam nas tabelas novas. Nenhum
-- lançamento existente é reclassificado como pró-labore ou distribuição.
-- Reconciliar antes e depois (scripts/financeiro-reconciliar.ts): as somas
-- de FinancialEntry não podem mudar.
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não
-- expressa (Prisma não faz diff de CHECK, então não gera drift).

-- CreateTable
CREATE TABLE "OfficePartner" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER,
    "name" TEXT NOT NULL,
    "sharePercent" DECIMAL(5,2) NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficePartner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProLaborePlan" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "partnerId" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "amount" DECIMAL(14,2),
    "referencePercent" DECIMAL(5,2),
    "referenceLabel" TEXT,
    "inssRate" DECIMAL(5,2) NOT NULL DEFAULT 11,
    "employerRate" DECIMAL(5,2) NOT NULL DEFAULT 20,
    "validFrom" DATE NOT NULL,
    "validTo" DATE,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProLaborePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProLaboreEvent" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "partnerId" INTEGER NOT NULL,
    "planId" INTEGER,
    "competenceMonth" DATE NOT NULL,
    "paymentDate" DATE NOT NULL,
    "grossAmount" DECIMAL(14,2) NOT NULL,
    "inssWithheld" DECIMAL(14,2) NOT NULL,
    "irrfWithheld" DECIMAL(14,2) NOT NULL,
    "employerCharge" DECIMAL(14,2) NOT NULL,
    "netAmount" DECIMAL(14,2) NOT NULL,
    "netEntryId" INTEGER,
    "inssEntryId" INTEGER,
    "irrfEntryId" INTEGER,
    "employerEntryId" INTEGER,
    "requestKey" TEXT NOT NULL,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProLaboreEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfitDistribution" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "partnerId" INTEGER NOT NULL,
    "financialEntryId" INTEGER NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "distributionDate" DATE NOT NULL,
    "aboveProfitConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "aboveProfitReason" TEXT,
    "notes" TEXT,
    "requestKey" TEXT NOT NULL,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfitDistribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartnerFinanceSettings" (
    "tenantId" TEXT NOT NULL,
    "structure" TEXT NOT NULL DEFAULT 'individual',
    "operationalReserveAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxReservePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "marginTargetPercent" DECIMAL(5,2),
    "inssCeiling" DECIMAL(14,2),
    "updatedById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartnerFinanceSettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateIndex
CREATE INDEX "OfficePartner_tenantId_idx" ON "OfficePartner"("tenantId");

-- CreateIndex
CREATE INDEX "ProLaborePlan_tenantId_partnerId_validFrom_idx" ON "ProLaborePlan"("tenantId", "partnerId", "validFrom");

-- CreateIndex
CREATE UNIQUE INDEX "ProLaboreEvent_netEntryId_key" ON "ProLaboreEvent"("netEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "ProLaboreEvent_inssEntryId_key" ON "ProLaboreEvent"("inssEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "ProLaboreEvent_irrfEntryId_key" ON "ProLaboreEvent"("irrfEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "ProLaboreEvent_employerEntryId_key" ON "ProLaboreEvent"("employerEntryId");

-- CreateIndex
CREATE INDEX "ProLaboreEvent_tenantId_partnerId_competenceMonth_idx" ON "ProLaboreEvent"("tenantId", "partnerId", "competenceMonth");

-- CreateIndex
CREATE UNIQUE INDEX "ProLaboreEvent_tenantId_requestKey_key" ON "ProLaboreEvent"("tenantId", "requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "ProfitDistribution_financialEntryId_key" ON "ProfitDistribution"("financialEntryId");

-- CreateIndex
CREATE INDEX "ProfitDistribution_tenantId_partnerId_distributionDate_idx" ON "ProfitDistribution"("tenantId", "partnerId", "distributionDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProfitDistribution_tenantId_requestKey_key" ON "ProfitDistribution"("tenantId", "requestKey");

-- AddForeignKey
ALTER TABLE "OfficePartner" ADD CONSTRAINT "OfficePartner_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficePartner" ADD CONSTRAINT "OfficePartner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaborePlan" ADD CONSTRAINT "ProLaborePlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaborePlan" ADD CONSTRAINT "ProLaborePlan_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OfficePartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaboreEvent" ADD CONSTRAINT "ProLaboreEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaboreEvent" ADD CONSTRAINT "ProLaboreEvent_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OfficePartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaboreEvent" ADD CONSTRAINT "ProLaboreEvent_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ProLaborePlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaboreEvent" ADD CONSTRAINT "ProLaboreEvent_netEntryId_fkey" FOREIGN KEY ("netEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaboreEvent" ADD CONSTRAINT "ProLaboreEvent_inssEntryId_fkey" FOREIGN KEY ("inssEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaboreEvent" ADD CONSTRAINT "ProLaboreEvent_irrfEntryId_fkey" FOREIGN KEY ("irrfEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProLaboreEvent" ADD CONSTRAINT "ProLaboreEvent_employerEntryId_fkey" FOREIGN KEY ("employerEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfitDistribution" ADD CONSTRAINT "ProfitDistribution_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfitDistribution" ADD CONSTRAINT "ProfitDistribution_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OfficePartner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfitDistribution" ADD CONSTRAINT "ProfitDistribution_financialEntryId_fkey" FOREIGN KEY ("financialEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerFinanceSettings" ADD CONSTRAINT "PartnerFinanceSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===================== SQL MANUAL =====================

ALTER TABLE "OfficePartner"
  ADD CONSTRAINT "OfficePartner_share_check" CHECK ("sharePercent" >= 0 AND "sharePercent" <= 100),
  ADD CONSTRAINT "OfficePartner_dates_check" CHECK ("endDate" IS NULL OR "endDate" >= "startDate");

ALTER TABLE "ProLaborePlan"
  ADD CONSTRAINT "ProLaborePlan_mode_check" CHECK ("mode" IN ('fixo', 'percentual_referencia')),
  ADD CONSTRAINT "ProLaborePlan_values_check" CHECK (
    ("mode" = 'fixo' AND "amount" > 0)
    OR ("mode" = 'percentual_referencia' AND "referencePercent" > 0)
  ),
  ADD CONSTRAINT "ProLaborePlan_rates_check" CHECK (
    "inssRate" >= 0 AND "inssRate" <= 100 AND "employerRate" >= 0 AND "employerRate" <= 100
  ),
  ADD CONSTRAINT "ProLaborePlan_dates_check" CHECK ("validTo" IS NULL OR "validTo" >= "validFrom");

-- Bruto = líquido + INSS retido + IRRF (centavo exato); nada negativo.
ALTER TABLE "ProLaboreEvent"
  ADD CONSTRAINT "ProLaboreEvent_amounts_check" CHECK (
    "grossAmount" > 0 AND "inssWithheld" >= 0 AND "irrfWithheld" >= 0
    AND "employerCharge" >= 0 AND "netAmount" >= 0
    AND "grossAmount" = "netAmount" + "inssWithheld" + "irrfWithheld"
  ),
  ADD CONSTRAINT "ProLaboreEvent_competence_check" CHECK (EXTRACT(DAY FROM "competenceMonth") = 1);

ALTER TABLE "ProfitDistribution"
  ADD CONSTRAINT "ProfitDistribution_amount_check" CHECK ("amount" > 0),
  ADD CONSTRAINT "ProfitDistribution_above_check" CHECK (
    NOT "aboveProfitConfirmed" OR length(trim(coalesce("aboveProfitReason", ''))) >= 10
  );

ALTER TABLE "PartnerFinanceSettings"
  ADD CONSTRAINT "PartnerFinanceSettings_structure_check" CHECK ("structure" IN ('individual', 'unipessoal', 'multiplos')),
  ADD CONSTRAINT "PartnerFinanceSettings_values_check" CHECK (
    "operationalReserveAmount" >= 0
    AND "taxReservePercent" >= 0 AND "taxReservePercent" <= 100
    AND ("marginTargetPercent" IS NULL OR ("marginTargetPercent" >= 0 AND "marginTargetPercent" <= 100))
    AND ("inssCeiling" IS NULL OR "inssCeiling" > 0)
  );
