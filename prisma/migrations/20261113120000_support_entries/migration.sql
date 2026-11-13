-- Feature-030: entradas de suporte do Master da LeadForge (uso único + trilha).
CREATE TABLE "SupportEntry" (
    "id" TEXT NOT NULL,
    "jti" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "masterEmail" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SupportEntry_jti_key" ON "SupportEntry"("jti");
CREATE INDEX "SupportEntry_tenantId_createdAt_idx" ON "SupportEntry"("tenantId", "createdAt");
