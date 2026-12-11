-- Financeiro 2027 — Fase 2: natureza, datas fiscais e idempotência.
-- Fórmulas e conciliação: docs/legispro/FINANCIAL_METRICS_CATALOG.md (§11–13).
--
-- Migration SOMENTE ADITIVA: colunas nulas, nenhum DROP, nenhum UPDATE de
-- lançamento histórico. Lançamento antigo fica com `nature` nula e a
-- natureza é inferida em leitura (resolveEntryNature). Antes e depois de
-- aplicar: `npx tsx scripts/financeiro-reconciliar.ts` e comparar.
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não
-- expressa (Prisma não faz diff de CHECK, então não gera drift).

-- AlterTable
ALTER TABLE "FinancialEntry" ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "externalSource" TEXT,
ADD COLUMN     "fiscalCompetenceMonth" DATE,
ADD COLUMN     "fiscalStatus" TEXT,
ADD COLUMN     "invoiceIssuedAt" DATE,
ADD COLUMN     "nature" TEXT,
ADD COLUMN     "originalAmount" DECIMAL(14,2),
ADD COLUMN     "requestKey" TEXT,
ADD COLUMN     "serviceDate" DATE;

-- AlterTable
ALTER TABLE "Agreement" ADD COLUMN     "requestKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "FinancialEntry_tenantId_requestKey_key" ON "FinancialEntry"("tenantId", "requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialEntry_tenantId_externalSource_externalId_key" ON "FinancialEntry"("tenantId", "externalSource", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Agreement_tenantId_requestKey_key" ON "Agreement"("tenantId", "requestKey");

-- ===================== SQL MANUAL =====================
-- Vocabulário fechado (src/lib/financeiro/nature.ts e validation.ts): qualquer
-- outro valor é erro de código. NULL continua permitido (histórico).
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_nature_check"
  CHECK ("nature" IS NULL OR "nature" IN (
    'receita_honorario', 'receita_outros', 'receita_financeira',
    'valor_cliente', 'repasse_parceiro', 'pagamento_advogado_contratado',
    'despesa_operacional', 'marketing', 'imposto', 'pro_labore',
    'encargo_patronal', 'distribuicao_lucro', 'emprestimo_socio',
    'aporte_socio', 'adiantamento_socio', 'transferencia', 'reembolso'
  ));
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_fiscalStatus_check"
  CHECK ("fiscalStatus" IS NULL OR "fiscalStatus" IN (
    'nao_aplicavel', 'a_reconhecer', 'reconhecido', 'tributado_anteriormente'
  ));
-- Origem externa só com as duas partes: chave parcial não deduplica.
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_external_pair_check"
  CHECK (("externalSource" IS NULL) = ("externalId" IS NULL));
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_originalAmount_check"
  CHECK ("originalAmount" IS NULL OR "originalAmount" > 0);
