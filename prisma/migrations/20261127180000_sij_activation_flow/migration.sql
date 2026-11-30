-- Fluxo comercial do SIJ (docs/monitoramento-juridico/ONBOARDING.md e
-- LEADFORGE-CONTRACT.md, alinhado à Feature-063 da LeadForge). Só ADITIVA:
-- 3 tabelas novas e o gatilho RETRO na medição da ingestão (tabela do
-- Bloco A, ainda não publicada).
-- Rollback: DROP TABLE "SijRetroUsage", "SijActivationRequest", "PlatformCommand";
-- e restaurar a CHECK de SijIngestRun.trigger.

-- CreateTable
CREATE TABLE "SijActivationRequest" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "monitoredOabId" INTEGER NOT NULL,
    "operation" TEXT NOT NULL DEFAULT 'ACTIVATE',
    "reason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "ticketStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "ticketId" TEXT,
    "ticketChannel" TEXT,
    "ticketAttempts" INTEGER NOT NULL DEFAULT 0,
    "ticketNextAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ticketError" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "slaDueAt" TIMESTAMP(3) NOT NULL,
    "retroRequested" BOOLEAN NOT NULL DEFAULT false,
    "failureCode" TEXT,
    "requestedById" INTEGER,
    "activatedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SijActivationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SijRetroUsage" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "activationRequestId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "months" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "windowFrom" TEXT,
    "windowTo" TEXT,
    "checkpoint" TEXT,
    "summary" JSONB,
    "paymentRef" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SijRetroUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformCommand" (
    "key" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "response" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformCommand_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "SijActivationRequest_idempotencyKey_key" ON "SijActivationRequest"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SijActivationRequest_tenantId_idx" ON "SijActivationRequest"("tenantId");

-- CreateIndex
CREATE INDEX "SijActivationRequest_ticketStatus_ticketNextAt_idx" ON "SijActivationRequest"("ticketStatus", "ticketNextAt");

-- CreateIndex
CREATE UNIQUE INDEX "SijRetroUsage_activationRequestId_key" ON "SijRetroUsage"("activationRequestId");

-- CreateIndex
CREATE INDEX "SijRetroUsage_status_idx" ON "SijRetroUsage"("status");

-- CreateIndex
CREATE INDEX "SijRetroUsage_tenantId_idx" ON "SijRetroUsage"("tenantId");

-- CreateIndex
CREATE INDEX "PlatformCommand_createdAt_idx" ON "PlatformCommand"("createdAt");

-- AddForeignKey
ALTER TABLE "SijActivationRequest" ADD CONSTRAINT "SijActivationRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SijActivationRequest" ADD CONSTRAINT "SijActivationRequest_monitoredOabId_fkey" FOREIGN KEY ("monitoredOabId") REFERENCES "MonitoredOab"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SijRetroUsage" ADD CONSTRAINT "SijRetroUsage_activationRequestId_fkey" FOREIGN KEY ("activationRequestId") REFERENCES "SijActivationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Parte 2 ---------------------------------------------------------------------

-- Um pedido aberto por OAB e operação (clique, pagamento ou cancelamento
-- repetido não duplica).
CREATE UNIQUE INDEX "SijActivationRequest_one_open_per_oab"
  ON "SijActivationRequest"("monitoredOabId", "operation") WHERE "status" = 'OPEN';

-- O retroativo gratuito vale uma vez por escritório.
CREATE UNIQUE INDEX "SijRetroUsage_one_free_per_tenant"
  ON "SijRetroUsage"("tenantId") WHERE "kind" = 'FREE' AND "status" <> 'CANCELLED';

ALTER TABLE "SijActivationRequest" ADD CONSTRAINT "SijActivationRequest_operation_check"
  CHECK ("operation" IN ('ACTIVATE', 'DEACTIVATE'));
ALTER TABLE "SijActivationRequest" ADD CONSTRAINT "SijActivationRequest_status_check"
  CHECK ("status" IN ('OPEN', 'ACTIVATED', 'DONE', 'CANCELLED', 'FAILED'));
ALTER TABLE "SijActivationRequest" ADD CONSTRAINT "SijActivationRequest_ticket_check"
  CHECK ("ticketStatus" IN ('PENDING', 'OPEN'));
ALTER TABLE "SijActivationRequest" ADD CONSTRAINT "SijActivationRequest_channel_check"
  CHECK ("ticketChannel" IS NULL OR "ticketChannel" IN ('STRUCTURED', 'SUPPORT'));
ALTER TABLE "SijRetroUsage" ADD CONSTRAINT "SijRetroUsage_kind_check"
  CHECK ("kind" IN ('FREE', 'PAID'));
ALTER TABLE "SijRetroUsage" ADD CONSTRAINT "SijRetroUsage_status_check"
  CHECK ("status" IN ('AWAITING_PAYMENT', 'WAITING_ACTIVATION', 'QUEUED', 'RUNNING', 'DONE', 'FAILED', 'CANCELLED'));
ALTER TABLE "SijRetroUsage" ADD CONSTRAINT "SijRetroUsage_months_check"
  CHECK ("months" BETWEEN 1 AND 12);

ALTER TABLE "SijIngestRun" DROP CONSTRAINT "SijIngestRun_trigger_check";
ALTER TABLE "SijIngestRun" ADD CONSTRAINT "SijIngestRun_trigger_check"
  CHECK ("trigger" IN ('CRON', 'MANUAL', 'REDISTRIBUTE', 'RETRO'));
