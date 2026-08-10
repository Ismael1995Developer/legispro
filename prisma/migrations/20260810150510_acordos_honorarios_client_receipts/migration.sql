-- Honorários e honorários sucumbenciais por parcela (parte do valor da
-- parcela que pertence ao escritório — o restante, calculado em runtime
-- como amount-feeAmount-succumbencyFeeAmount, é o valor do cliente).
-- AlterTable
ALTER TABLE "AgreementInstallment" ADD COLUMN     "feeAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "succumbencyFeeAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- Backfill: até aqui todo acordo era 100% honorário do escritório (nunca
-- existiu repasse ao cliente) — preserva essa regra para parcelas já
-- existentes em vez de zerá-las com o DEFAULT da coluna nova.
UPDATE "AgreementInstallment" ai
SET "feeAmount" = fe."amount"
FROM "FinancialEntry" fe
WHERE fe.id = ai."financialEntryId";

-- CreateTable
CREATE TABLE "ClientCaseReceipt" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "processId" INTEGER,
    "sourceType" TEXT NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "agreementInstallmentId" INTEGER,
    "amount" DECIMAL(14,2) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientCaseReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClientCaseReceipt_agreementInstallmentId_key" ON "ClientCaseReceipt"("agreementInstallmentId");

-- CreateIndex
CREATE INDEX "ClientCaseReceipt_clientId_idx" ON "ClientCaseReceipt"("clientId");

-- CreateIndex
CREATE INDEX "ClientCaseReceipt_processId_idx" ON "ClientCaseReceipt"("processId");

-- CreateIndex
CREATE UNIQUE INDEX "ClientCaseReceipt_sourceType_sourceId_key" ON "ClientCaseReceipt"("sourceType", "sourceId");

-- AddForeignKey
ALTER TABLE "ClientCaseReceipt" ADD CONSTRAINT "ClientCaseReceipt_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientCaseReceipt" ADD CONSTRAINT "ClientCaseReceipt_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientCaseReceipt" ADD CONSTRAINT "ClientCaseReceipt_agreementInstallmentId_fkey" FOREIGN KEY ("agreementInstallmentId") REFERENCES "AgreementInstallment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
