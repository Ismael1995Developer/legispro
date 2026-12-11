-- Financeiro 2027 — Fase 4: liquidações (N por título) e contas.
-- Desenho: docs/legispro/FINANCIAL_METRICS_CATALOG.md (§13) e
-- src/lib/financeiro/settlement.ts.
--
-- Migration SOMENTE ADITIVA: tabelas novas, vazias. A baixa atual
-- (`paidAmount`/`paidAt`) continua valendo como cache; o backfill idempotente
-- `scripts/financeiro-backfill-liquidacoes.ts` cria um `pagamento` por título
-- já pago, sem alterar o título. Reconciliar antes e depois.
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não
-- expressa (Prisma não faz diff de CHECK, então não gera drift).

-- CreateTable
CREATE TABLE "FinancialSettlement" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "financialEntryId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "settledAt" TIMESTAMP(3) NOT NULL,
    "paymentMethod" TEXT,
    "accountId" INTEGER,
    "receiptReference" TEXT,
    "notes" TEXT,
    "companionEntryId" INTEGER,
    "reversedAt" TIMESTAMP(3),
    "reversedById" INTEGER,
    "reverseReason" TEXT,
    "requestKey" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialSettlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialAccount" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'banco',
    "openingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "openingDate" DATE,
    "reconciled" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinancialAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinancialSettlement_companionEntryId_key" ON "FinancialSettlement"("companionEntryId");

-- CreateIndex
CREATE INDEX "FinancialSettlement_financialEntryId_idx" ON "FinancialSettlement"("financialEntryId");

-- CreateIndex
CREATE INDEX "FinancialSettlement_tenantId_settledAt_idx" ON "FinancialSettlement"("tenantId", "settledAt");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialSettlement_tenantId_requestKey_key" ON "FinancialSettlement"("tenantId", "requestKey");

-- CreateIndex
CREATE INDEX "FinancialAccount_tenantId_active_idx" ON "FinancialAccount"("tenantId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialAccount_tenantId_name_key" ON "FinancialAccount"("tenantId", "name");

-- AddForeignKey
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_financialEntryId_fkey" FOREIGN KEY ("financialEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "FinancialAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_companionEntryId_fkey" FOREIGN KEY ("companionEntryId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_reversedById_fkey" FOREIGN KEY ("reversedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialAccount" ADD CONSTRAINT "FinancialAccount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===================== SQL MANUAL =====================
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_kind_check"
  CHECK ("kind" IN (
    'pagamento', 'desconto', 'perda', 'ajuste_autorizado',
    'juros', 'multa', 'correcao', 'adiantamento', 'outro_ajuste'
  ));
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_amount_check"
  CHECK ("amount" > 0);
-- Estorno é sempre completo: data, autor e motivo juntos.
ALTER TABLE "FinancialSettlement" ADD CONSTRAINT "FinancialSettlement_reversal_check"
  CHECK (("reversedAt" IS NULL) = ("reverseReason" IS NULL));
ALTER TABLE "FinancialAccount" ADD CONSTRAINT "FinancialAccount_kind_check"
  CHECK ("kind" IN ('banco', 'caixa', 'aplicacao'));
