-- Feature-031.5: a unicidade do evento do Google passa a ser POR ESCRITÓRIO.
-- Dois escritórios ligados à mesma agenda do Google (mesmo googleEventId e
-- googleCalendarId, ex.: "primary") colidiam no índice global (P2002) e a
-- sincronização do segundo falhava. O índice novo é mais fraco que o antigo
-- (acrescenta tenantId), então não pode falhar com os dados existentes.

-- DropIndex
DROP INDEX "AgendaEvent_googleEventId_googleCalendarId_key";

-- CreateIndex
CREATE UNIQUE INDEX "AgendaEvent_tenantId_googleEventId_googleCalendarId_key" ON "AgendaEvent"("tenantId", "googleEventId", "googleCalendarId");
