-- Composição da parcela (reforço/desconto) para edição individual sem
-- afetar as demais. `baseAmount` nasce opcional para permitir o backfill
-- abaixo antes de virar NOT NULL (protege ambientes com dados existentes).
-- AlterTable
ALTER TABLE "AgreementInstallment" ADD COLUMN "adjustmentAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;
ALTER TABLE "AgreementInstallment" ADD COLUMN "baseAmount" DECIMAL(14,2);
ALTER TABLE "AgreementInstallment" ADD COLUMN "customNote" TEXT;
ALTER TABLE "AgreementInstallment" ADD COLUMN "discountAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;
ALTER TABLE "AgreementInstallment" ADD COLUMN "isCustomized" BOOLEAN NOT NULL DEFAULT false;

-- Backfill de parcelas já existentes: valor base = valor atual do lançamento
-- vinculado (sem reforço/desconto retroativo — preserva o valor já registrado).
UPDATE "AgreementInstallment" ai
SET "baseAmount" = fe."amount"
FROM "FinancialEntry" fe
WHERE fe.id = ai."financialEntryId";

ALTER TABLE "AgreementInstallment" ALTER COLUMN "baseAmount" SET NOT NULL;

-- Número do acordo passa a ser obrigatório e único (gerado no backend).
-- Backfill defensivo para eventuais registros antigos sem número.
UPDATE "Agreement"
SET "agreementNumber" = 'ACD-' || to_char(now(), 'YYMM') || '-' || upper(substr(md5(random()::text || id::text), 1, 6))
WHERE "agreementNumber" IS NULL;

-- AlterTable
ALTER TABLE "Agreement" ALTER COLUMN "agreementNumber" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Agreement_agreementNumber_key" ON "Agreement"("agreementNumber");

-- Dinheiro em Decimal, não em float (evita erro de arredondamento).
-- AlterTable
ALTER TABLE "FinancialEntry" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "paidAmount" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "Process" ALTER COLUMN "claimValue" SET DATA TYPE DECIMAL(14,2);
