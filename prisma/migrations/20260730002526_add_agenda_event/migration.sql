-- CreateTable
CREATE TABLE "AgendaEvent" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3),
    "allDay" BOOLEAN NOT NULL DEFAULT false,
    "category" TEXT NOT NULL,
    "categorySource" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'A_FAZER',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "responsibleId" INTEGER,
    "clientId" INTEGER,
    "processId" INTEGER,
    "location" TEXT,
    "modality" TEXT,
    "meetLink" TEXT,
    "notes" TEXT,
    "googleEventId" TEXT,
    "googleCalendarId" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "syncStatus" TEXT,
    "syncError" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgendaEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_AgendaEventParticipants" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_AgendaEventParticipants_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "AgendaEvent_start_idx" ON "AgendaEvent"("start");

-- CreateIndex
CREATE INDEX "AgendaEvent_category_status_idx" ON "AgendaEvent"("category", "status");

-- CreateIndex
CREATE INDEX "AgendaEvent_processId_idx" ON "AgendaEvent"("processId");

-- CreateIndex
CREATE INDEX "AgendaEvent_clientId_idx" ON "AgendaEvent"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "AgendaEvent_googleEventId_googleCalendarId_key" ON "AgendaEvent"("googleEventId", "googleCalendarId");

-- CreateIndex
CREATE INDEX "_AgendaEventParticipants_B_index" ON "_AgendaEventParticipants"("B");

-- AddForeignKey
ALTER TABLE "AgendaEvent" ADD CONSTRAINT "AgendaEvent_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaEvent" ADD CONSTRAINT "AgendaEvent_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaEvent" ADD CONSTRAINT "AgendaEvent_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaEvent" ADD CONSTRAINT "AgendaEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AgendaEventParticipants" ADD CONSTRAINT "_AgendaEventParticipants_A_fkey" FOREIGN KEY ("A") REFERENCES "AgendaEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AgendaEventParticipants" ADD CONSTRAINT "_AgendaEventParticipants_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
