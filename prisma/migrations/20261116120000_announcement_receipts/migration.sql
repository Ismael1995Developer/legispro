-- Bug-033: anúncios e novidades da LeadForge que o usuário fechou ou leu (o conteúdo fica na LeadForge).
CREATE TABLE "AnnouncementReceipt" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "announcementId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnnouncementReceipt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnnouncementReceipt_userId_announcementId_key" ON "AnnouncementReceipt"("userId", "announcementId");
CREATE INDEX "AnnouncementReceipt_tenantId_idx" ON "AnnouncementReceipt"("tenantId");

ALTER TABLE "AnnouncementReceipt" ADD CONSTRAINT "AnnouncementReceipt_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AnnouncementReceipt" ADD CONSTRAINT "AnnouncementReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
