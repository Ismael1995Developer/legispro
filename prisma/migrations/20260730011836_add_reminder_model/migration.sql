-- CreateTable
CREATE TABLE "Reminder" (
    "id" SERIAL NOT NULL,
    "deadlineId" INTEGER,
    "hearingId" INTEGER,
    "bookingId" INTEGER,
    "agendaEventId" INTEGER,
    "offsetMinutes" INTEGER NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "sentAt" TIMESTAMP(3),
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Reminder_status_scheduledFor_idx" ON "Reminder"("status", "scheduledFor");

-- CreateIndex
CREATE UNIQUE INDEX "Reminder_deadlineId_offsetMinutes_key" ON "Reminder"("deadlineId", "offsetMinutes");

-- CreateIndex
CREATE UNIQUE INDEX "Reminder_hearingId_offsetMinutes_key" ON "Reminder"("hearingId", "offsetMinutes");

-- CreateIndex
CREATE UNIQUE INDEX "Reminder_bookingId_offsetMinutes_key" ON "Reminder"("bookingId", "offsetMinutes");

-- CreateIndex
CREATE UNIQUE INDEX "Reminder_agendaEventId_offsetMinutes_key" ON "Reminder"("agendaEventId", "offsetMinutes");

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_deadlineId_fkey" FOREIGN KEY ("deadlineId") REFERENCES "Deadline"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_hearingId_fkey" FOREIGN KEY ("hearingId") REFERENCES "Hearing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_agendaEventId_fkey" FOREIGN KEY ("agendaEventId") REFERENCES "AgendaEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
