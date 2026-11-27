-- SEC-007 (docs/reliability/SECURITY.md): revogação de sessão por token (logout).
-- Aditiva: tabela nova, nenhum dado existente é alterado.
-- Rollback: DROP TABLE "SessionRevocation";

CREATE TABLE "SessionRevocation" (
    "jti" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionRevocation_pkey" PRIMARY KEY ("jti")
);

CREATE INDEX "SessionRevocation_userId_idx" ON "SessionRevocation"("userId");

CREATE INDEX "SessionRevocation_expiresAt_idx" ON "SessionRevocation"("expiresAt");

ALTER TABLE "SessionRevocation" ADD CONSTRAINT "SessionRevocation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
