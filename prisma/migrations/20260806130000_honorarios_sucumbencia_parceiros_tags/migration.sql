-- AlterTable
ALTER TABLE "FinancialEntry" ADD COLUMN     "partnerLawyerId" INTEGER;

-- CreateTable
CREATE TABLE "Lawyer" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "oab" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lawyer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeConfiguration" (
    "id" SERIAL NOT NULL,
    "processId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "percentage" DECIMAL(5,2),
    "fixedAmount" DECIMAL(14,2),
    "fixedPaymentPlan" TEXT,
    "recurringAmount" DECIMAL(14,2),
    "recurringFrequency" TEXT,
    "recurringStartDate" TIMESTAMP(3),
    "recurringEndDate" TIMESTAMP(3),
    "recurringOccurrences" INTEGER,
    "recurringDueDay" INTEGER,
    "recurringAutoRenew" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeeConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SuccumbencyFee" (
    "id" SERIAL NOT NULL,
    "processId" INTEGER NOT NULL,
    "hasProvision" BOOLEAN NOT NULL DEFAULT false,
    "type" TEXT,
    "fixedAmount" DECIMAL(14,2),
    "percentage" DECIMAL(5,2),
    "baseType" TEXT,
    "manualBaseAmount" DECIMAL(14,2),
    "estimatedAmount" DECIMAL(14,2),
    "definedAmount" DECIMAL(14,2),
    "definedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'nao_definido',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SuccumbencyFee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessPartnerLawyer" (
    "id" SERIAL NOT NULL,
    "processId" INTEGER NOT NULL,
    "lawyerId" INTEGER NOT NULL,
    "participationType" TEXT NOT NULL,
    "percentage" DECIMAL(5,2),
    "fixedAmount" DECIMAL(14,2),
    "includeSuccumbency" BOOLEAN NOT NULL DEFAULT false,
    "agreementDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessPartnerLawyer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tag" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#8b0000',
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_ProcessTags" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_ProcessTags_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "Lawyer_active_idx" ON "Lawyer"("active");

-- CreateIndex
CREATE INDEX "Lawyer_name_idx" ON "Lawyer"("name");

-- CreateIndex
CREATE INDEX "FeeConfiguration_processId_idx" ON "FeeConfiguration"("processId");

-- CreateIndex
CREATE UNIQUE INDEX "SuccumbencyFee_processId_key" ON "SuccumbencyFee"("processId");

-- CreateIndex
CREATE INDEX "ProcessPartnerLawyer_processId_idx" ON "ProcessPartnerLawyer"("processId");

-- CreateIndex
CREATE INDEX "ProcessPartnerLawyer_lawyerId_idx" ON "ProcessPartnerLawyer"("lawyerId");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_name_key" ON "Tag"("name");

-- CreateIndex
CREATE INDEX "Tag_archived_idx" ON "Tag"("archived");

-- CreateIndex
CREATE INDEX "_ProcessTags_B_index" ON "_ProcessTags"("B");

-- CreateIndex
CREATE INDEX "FinancialEntry_partnerLawyerId_idx" ON "FinancialEntry"("partnerLawyerId");

-- AddForeignKey
ALTER TABLE "FinancialEntry" ADD CONSTRAINT "FinancialEntry_partnerLawyerId_fkey" FOREIGN KEY ("partnerLawyerId") REFERENCES "ProcessPartnerLawyer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeConfiguration" ADD CONSTRAINT "FeeConfiguration_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SuccumbencyFee" ADD CONSTRAINT "SuccumbencyFee_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessPartnerLawyer" ADD CONSTRAINT "ProcessPartnerLawyer_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessPartnerLawyer" ADD CONSTRAINT "ProcessPartnerLawyer_lawyerId_fkey" FOREIGN KEY ("lawyerId") REFERENCES "Lawyer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ProcessTags" ADD CONSTRAINT "_ProcessTags_A_fkey" FOREIGN KEY ("A") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ProcessTags" ADD CONSTRAINT "_ProcessTags_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

