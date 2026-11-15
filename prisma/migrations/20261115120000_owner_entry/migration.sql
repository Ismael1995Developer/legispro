-- Feature-033.D2: entrada do titular pela LeadForge ("Abrir LegisPro"). O jti do token é único (uso único).
CREATE TABLE "OwnerEntry" (
    "id" TEXT NOT NULL,
    "jti" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OwnerEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OwnerEntry_jti_key" ON "OwnerEntry"("jti");
CREATE INDEX "OwnerEntry_tenantId_createdAt_idx" ON "OwnerEntry"("tenantId", "createdAt");
CREATE INDEX "OwnerEntry_userId_idx" ON "OwnerEntry"("userId");

ALTER TABLE "OwnerEntry" ADD CONSTRAINT "OwnerEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OwnerEntry" ADD CONSTRAINT "OwnerEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
