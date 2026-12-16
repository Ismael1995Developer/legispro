-- Feature-074 (LeadForge): lembrete opcional da data de nascimento no painel.
-- Aditiva: tabela nova, nada existente muda.
CREATE TABLE "BirthDatePrompt" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "eligibleFrom" TIMESTAMP(3) NOT NULL,
    "shownCount" INTEGER NOT NULL DEFAULT 0,
    "lastShownAt" TIMESTAMP(3),
    "deferredAt" TIMESTAMP(3),
    "reservedUntil" TIMESTAMP(3),
    "reservationToken" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BirthDatePrompt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BirthDatePrompt_userId_key" ON "BirthDatePrompt"("userId");

ALTER TABLE "BirthDatePrompt" ADD CONSTRAINT "BirthDatePrompt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
