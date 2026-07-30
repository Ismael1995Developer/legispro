-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "googleCalendarId" TEXT,
ADD COLUMN     "lastSyncedAt" TIMESTAMP(3),
ADD COLUMN     "syncError" TEXT,
ADD COLUMN     "syncStatus" TEXT;
