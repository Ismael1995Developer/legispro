-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "acquisitionChannel" TEXT,
ADD COLUMN     "referredBy" TEXT;

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "lastSource" TEXT,
ADD COLUMN     "source" TEXT;

-- CreateTable
CREATE TABLE "MarketingInvestment" (
    "id" SERIAL NOT NULL,
    "channel" TEXT NOT NULL,
    "campaign" TEXT,
    "platform" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "externalCampaignId" TEXT,
    "externalAccountId" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingInvestment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketingInvestment_channel_startDate_idx" ON "MarketingInvestment"("channel", "startDate");

-- CreateIndex
CREATE INDEX "MarketingInvestment_startDate_endDate_idx" ON "MarketingInvestment"("startDate", "endDate");

-- AddForeignKey
ALTER TABLE "MarketingInvestment" ADD CONSTRAINT "MarketingInvestment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

