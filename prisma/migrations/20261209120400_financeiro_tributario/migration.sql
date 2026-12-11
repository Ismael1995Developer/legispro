-- Financeiro 2027 — Fase 7: regras tributárias versionadas, perfil
-- tributário do escritório e apuração mensal com snapshot e fechamento.
-- Regras: src/lib/tributario/simples.ts e src/lib/tributario/service.ts.
--
-- Migration SOMENTE ADITIVA: 3 tabelas novas. Nenhum lançamento muda e
-- nenhum `fiscalStatus` é preenchido aqui — marcar receitas de 2026 como
-- `tributado_anteriormente` é ação explícita na tela, com confirmação do
-- contador. As regras (TaxRuleSet) NÃO são inseridas pela migration: vêm de
-- prisma/tax-rules/*.json via scripts/tributario-regras.ts, depois de
-- revisadas. Reconciliar antes e depois (scripts/financeiro-reconciliar.ts).
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não
-- expressa (Prisma não faz diff de CHECK, então não gera drift).

-- CreateTable
CREATE TABLE "TaxRuleSet" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "regime" TEXT NOT NULL,
    "annex" TEXT,
    "tax" TEXT NOT NULL,
    "uf" TEXT,
    "municipality" TEXT,
    "brackets" JSONB NOT NULL,
    "apportionment" JSONB,
    "base" TEXT NOT NULL,
    "legalSource" TEXT NOT NULL,
    "validFrom" DATE NOT NULL,
    "validTo" DATE,
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxRuleSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantTaxProfile" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "regime" TEXT NOT NULL,
    "uf" TEXT,
    "municipality" TEXT,
    "ibsCbsCollection" TEXT NOT NULL DEFAULT 'a_confirmar',
    "ibsCbsRatePercent" DECIMAL(5,2),
    "mode" TEXT NOT NULL,
    "reservePercent" DECIMAL(5,2),
    "art127Eligible" BOOLEAN NOT NULL DEFAULT false,
    "art127ConfirmedAt" DATE,
    "art127ValidFrom" DATE,
    "art127ValidTo" DATE,
    "openedAt" DATE,
    "priorMonthlyRevenue" JSONB,
    "validFrom" DATE NOT NULL,
    "validTo" DATE,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantTaxProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxPeriodAssessment" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "periodMonth" DATE NOT NULL,
    "profileId" INTEGER,
    "ruleSetId" INTEGER,
    "mode" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "revenueBase" DECIMAL(14,2) NOT NULL,
    "rbt12" DECIMAL(14,2),
    "effectiveRate" DECIMAL(9,6),
    "estimatedAmount" DECIMAL(14,2),
    "assessedAmount" DECIMAL(14,2),
    "dueDate" DATE,
    "paymentEntryId" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'aberto',
    "closedAt" TIMESTAMP(3),
    "closedById" INTEGER,
    "reopenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxPeriodAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaxRuleSet_code_status_validFrom_idx" ON "TaxRuleSet"("code", "status", "validFrom");

-- CreateIndex
CREATE UNIQUE INDEX "TaxRuleSet_code_version_key" ON "TaxRuleSet"("code", "version");

-- CreateIndex
CREATE INDEX "TenantTaxProfile_tenantId_validFrom_idx" ON "TenantTaxProfile"("tenantId", "validFrom");

-- CreateIndex
CREATE UNIQUE INDEX "TaxPeriodAssessment_paymentEntryId_key" ON "TaxPeriodAssessment"("paymentEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxPeriodAssessment_tenantId_periodMonth_key" ON "TaxPeriodAssessment"("tenantId", "periodMonth");

-- AddForeignKey
ALTER TABLE "TenantTaxProfile" ADD CONSTRAINT "TenantTaxProfile_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxPeriodAssessment" ADD CONSTRAINT "TaxPeriodAssessment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxPeriodAssessment" ADD CONSTRAINT "TaxPeriodAssessment_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "TenantTaxProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxPeriodAssessment" ADD CONSTRAINT "TaxPeriodAssessment_ruleSetId_fkey" FOREIGN KEY ("ruleSetId") REFERENCES "TaxRuleSet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxPeriodAssessment" ADD CONSTRAINT "TaxPeriodAssessment_paymentEntryId_fkey" FOREIGN KEY ("paymentEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===================== SQL MANUAL =====================

ALTER TABLE "TaxRuleSet"
  ADD CONSTRAINT "TaxRuleSet_status_check" CHECK ("status" IN ('rascunho', 'validado', 'publicado')),
  ADD CONSTRAINT "TaxRuleSet_version_check" CHECK ("version" >= 1),
  ADD CONSTRAINT "TaxRuleSet_dates_check" CHECK ("validTo" IS NULL OR "validTo" >= "validFrom"),
  ADD CONSTRAINT "TaxRuleSet_brackets_check" CHECK (jsonb_typeof("brackets") = 'array');

ALTER TABLE "TenantTaxProfile"
  ADD CONSTRAINT "TenantTaxProfile_regime_check" CHECK (
    "regime" IN ('simples_iv', 'simples_iv_ibs_cbs_fora', 'presumido', 'real', 'pf', 'personalizado')
  ),
  ADD CONSTRAINT "TenantTaxProfile_mode_check" CHECK ("mode" IN ('reserva_percentual', 'estimativa', 'apurado_contador')),
  ADD CONSTRAINT "TenantTaxProfile_ibs_cbs_check" CHECK ("ibsCbsCollection" IN ('dentro', 'fora', 'a_confirmar')),
  ADD CONSTRAINT "TenantTaxProfile_percent_check" CHECK (
    ("reservePercent" IS NULL OR ("reservePercent" >= 0 AND "reservePercent" <= 100))
    AND ("ibsCbsRatePercent" IS NULL OR ("ibsCbsRatePercent" >= 0 AND "ibsCbsRatePercent" <= 100))
  ),
  ADD CONSTRAINT "TenantTaxProfile_reserve_check" CHECK ("mode" <> 'reserva_percentual' OR "reservePercent" IS NOT NULL),
  ADD CONSTRAINT "TenantTaxProfile_estimate_check" CHECK (
    "mode" <> 'estimativa' OR "regime" IN ('simples_iv', 'simples_iv_ibs_cbs_fora')
  ),
  ADD CONSTRAINT "TenantTaxProfile_art127_check" CHECK (NOT "art127Eligible" OR "art127ConfirmedAt" IS NOT NULL),
  ADD CONSTRAINT "TenantTaxProfile_dates_check" CHECK ("validTo" IS NULL OR "validTo" >= "validFrom");

ALTER TABLE "TaxPeriodAssessment"
  ADD CONSTRAINT "TaxPeriodAssessment_status_check" CHECK ("status" IN ('aberto', 'fechado')),
  ADD CONSTRAINT "TaxPeriodAssessment_period_check" CHECK (EXTRACT(DAY FROM "periodMonth") = 1),
  ADD CONSTRAINT "TaxPeriodAssessment_amounts_check" CHECK (
    "revenueBase" >= 0
    AND ("estimatedAmount" IS NULL OR "estimatedAmount" >= 0)
    AND ("assessedAmount" IS NULL OR "assessedAmount" >= 0)
  ),
  ADD CONSTRAINT "TaxPeriodAssessment_closed_check" CHECK ("status" <> 'fechado' OR "closedAt" IS NOT NULL);
