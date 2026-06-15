-- CreateTable
CREATE TABLE "Booking" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clientName" TEXT NOT NULL,
    "clientEmail" TEXT NOT NULL,
    "clientPhone" TEXT NOT NULL,
    "clientCpf" TEXT,
    "lawyerId" INTEGER,
    "lawyerName" TEXT NOT NULL,
    "lawyerEmail" TEXT NOT NULL,
    "area" TEXT,
    "caseDescription" TEXT,
    "notes" TEXT,
    "urgency" TEXT NOT NULL DEFAULT 'medium',
    "preferredDate" TEXT NOT NULL,
    "preferredTime" TEXT NOT NULL,
    "consultationType" TEXT NOT NULL DEFAULT 'presencial',
    "status" TEXT NOT NULL DEFAULT 'NOVO',
    "source" TEXT NOT NULL DEFAULT 'website',
    "lgpdConsent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "Booking_status_createdAt_idx" ON "Booking"("status", "createdAt");
