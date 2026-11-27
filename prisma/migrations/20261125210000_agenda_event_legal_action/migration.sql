-- Espelho do prazo da ação na Agenda (um evento por ação).
ALTER TABLE "AgendaEvent" ADD COLUMN "legalActionId" INTEGER;

CREATE UNIQUE INDEX "AgendaEvent_legalActionId_key" ON "AgendaEvent"("legalActionId");

ALTER TABLE "AgendaEvent" ADD CONSTRAINT "AgendaEvent_legalActionId_fkey" FOREIGN KEY ("legalActionId") REFERENCES "LegalAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ações que já tinham prazo entram na Agenda ligadas ao cliente e ao processo.
INSERT INTO "AgendaEvent" (
    "tenantId",
    "title",
    "description",
    "start",
    "allDay",
    "category",
    "categorySource",
    "origin",
    "status",
    "priority",
    "responsibleId",
    "clientId",
    "processId",
    "legalActionId",
    "createdById",
    "createdAt",
    "updatedAt"
)
SELECT
    a."tenantId",
    a."title",
    a."description",
    a."dueDate",
    true,
    'PRAZO',
    'AUTO',
    'INTERNO',
    CASE s."key"
        WHEN 'CONCLUIDA' THEN 'CONCLUIDO'
        WHEN 'CANCELADA' THEN 'CANCELADO'
        ELSE 'A_FAZER'
    END,
    a."priority",
    a."responsibleId",
    a."clientId",
    a."processId",
    a."id",
    a."createdById",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "LegalAction" a
JOIN "LegalActionStage" s ON s."id" = a."stageId"
WHERE a."dueDate" IS NOT NULL
  AND a."tenantId" IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM "AgendaEvent" e WHERE e."legalActionId" = a."id"
  );
