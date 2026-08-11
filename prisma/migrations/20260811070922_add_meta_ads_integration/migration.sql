-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "lastSourceAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "MarketingAdAccount" (
    "id" SERIAL NOT NULL,
    "platform" TEXT NOT NULL,
    "externalAccountId" TEXT NOT NULL,
    "name" TEXT,
    "currency" TEXT,
    "timezone" TEXT,
    "status" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingAdAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingCampaign" (
    "id" SERIAL NOT NULL,
    "platform" TEXT NOT NULL,
    "externalCampaignId" TEXT NOT NULL,
    "adAccountId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "objective" TEXT,
    "status" TEXT,
    "effectiveStatus" TEXT,
    "createdTime" TIMESTAMP(3),
    "startTime" TIMESTAMP(3),
    "stopTime" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingAdSet" (
    "id" SERIAL NOT NULL,
    "platform" TEXT NOT NULL,
    "externalAdSetId" TEXT NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT,
    "effectiveStatus" TEXT,
    "optimizationGoal" TEXT,
    "dailyBudget" DECIMAL(14,2),
    "lifetimeBudget" DECIMAL(14,2),
    "startTime" TIMESTAMP(3),
    "endTime" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingAdSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingAd" (
    "id" SERIAL NOT NULL,
    "platform" TEXT NOT NULL,
    "externalAdId" TEXT NOT NULL,
    "adSetId" INTEGER NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT,
    "effectiveStatus" TEXT,
    "createdTime" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingAd_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingCampaignInsight" (
    "id" SERIAL NOT NULL,
    "platform" TEXT NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "spend" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "leads" INTEGER NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingCampaignInsight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingSyncLog" (
    "id" SERIAL NOT NULL,
    "provider" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "recordsRead" INTEGER NOT NULL DEFAULT 0,
    "recordsCreated" INTEGER NOT NULL DEFAULT 0,
    "recordsUpdated" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "triggeredById" INTEGER,

    CONSTRAINT "MarketingSyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MarketingAdAccount_platform_externalAccountId_key" ON "MarketingAdAccount"("platform", "externalAccountId");

-- CreateIndex
CREATE INDEX "MarketingCampaign_adAccountId_idx" ON "MarketingCampaign"("adAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingCampaign_platform_externalCampaignId_key" ON "MarketingCampaign"("platform", "externalCampaignId");

-- CreateIndex
CREATE INDEX "MarketingAdSet_campaignId_idx" ON "MarketingAdSet"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingAdSet_platform_externalAdSetId_key" ON "MarketingAdSet"("platform", "externalAdSetId");

-- CreateIndex
CREATE INDEX "MarketingAd_adSetId_idx" ON "MarketingAd"("adSetId");

-- CreateIndex
CREATE INDEX "MarketingAd_campaignId_idx" ON "MarketingAd"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingAd_platform_externalAdId_key" ON "MarketingAd"("platform", "externalAdId");

-- CreateIndex
CREATE INDEX "MarketingCampaignInsight_campaignId_date_idx" ON "MarketingCampaignInsight"("campaignId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingCampaignInsight_platform_campaignId_date_key" ON "MarketingCampaignInsight"("platform", "campaignId", "date");

-- CreateIndex
CREATE INDEX "MarketingSyncLog_provider_startedAt_idx" ON "MarketingSyncLog"("provider", "startedAt");

-- AddForeignKey
ALTER TABLE "MarketingCampaign" ADD CONSTRAINT "MarketingCampaign_adAccountId_fkey" FOREIGN KEY ("adAccountId") REFERENCES "MarketingAdAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingAdSet" ADD CONSTRAINT "MarketingAdSet_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingAd" ADD CONSTRAINT "MarketingAd_adSetId_fkey" FOREIGN KEY ("adSetId") REFERENCES "MarketingAdSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingAd" ADD CONSTRAINT "MarketingAd_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingCampaignInsight" ADD CONSTRAINT "MarketingCampaignInsight_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingSyncLog" ADD CONSTRAINT "MarketingSyncLog_triggeredById_fkey" FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

