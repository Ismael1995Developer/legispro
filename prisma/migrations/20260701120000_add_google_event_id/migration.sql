-- AlterTable: guarda o id do evento no Google Agenda para sincronizar sem duplicar.
ALTER TABLE "Booking" ADD COLUMN "googleEventId" TEXT;
ALTER TABLE "Deadline" ADD COLUMN "googleEventId" TEXT;
ALTER TABLE "Hearing" ADD COLUMN "googleEventId" TEXT;
