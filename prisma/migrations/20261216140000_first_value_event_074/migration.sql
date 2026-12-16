-- Feature-074.7: primeiro valor por escritório (análise e tarefa), exemplo
-- separado do uso real. Aditiva: tabela nova, nada existente muda.
CREATE TABLE "FirstValueEvent" (
    "tenantId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FirstValueEvent_pkey" PRIMARY KEY ("tenantId","kind","origin"),
    CONSTRAINT "FirstValueEvent_kind_check" CHECK ("kind" IN ('analysis_done', 'task_confirmed')),
    CONSTRAINT "FirstValueEvent_origin_check" CHECK ("origin" IN ('exemplo', 'usuario'))
);

CREATE INDEX "FirstValueEvent_firstAt_idx" ON "FirstValueEvent"("firstAt");

ALTER TABLE "FirstValueEvent" ADD CONSTRAINT "FirstValueEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
