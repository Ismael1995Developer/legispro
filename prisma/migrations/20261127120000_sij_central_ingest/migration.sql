-- Bloco A1/A2 (docs/monitoramento-juridico/ROADMAP.md): ingestão central do
-- SIJ (MJ-001) e OAB monitorada. Só ADITIVA: 4 tabelas novas, nenhuma coluna
-- ou índice em tabela existente, nenhum dado movido. Rollback: DROP TABLE das
-- 4 tabelas (RUNBOOK), sem efeito nas publicações já gravadas.
--
-- Parte 1 gerada por `prisma migrate diff`; parte 2 (índice parcial e CHECKs)
-- escrita à mão, porque o DSL do Prisma não as expressa.

-- CreateTable
CREATE TABLE "MonitoredOab" (
    "id" SERIAL NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" INTEGER,
    "uf" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "label" TEXT,
    "source" TEXT NOT NULL,
    "djenEnabled" BOOLEAN NOT NULL DEFAULT false,
    "sijStatus" TEXT NOT NULL DEFAULT 'NONE',
    "sijAccountKey" TEXT,
    "sijRequestedAt" TIMESTAMP(3),
    "sijRequestedById" INTEGER,
    "sijRegisteredAt" TIMESTAMP(3),
    "sijActivatedAt" TIMESTAMP(3),
    "sijActivatedBy" TEXT,
    "sijSuspendedAt" TIMESTAMP(3),
    "sijSharedApproved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonitoredOab_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SijIngestRun" (
    "id" SERIAL NOT NULL,
    "accountKey" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "windowFrom" TEXT,
    "windowTo" TEXT,
    "apiCalls" INTEGER NOT NULL DEFAULT 0,
    "pages" INTEGER NOT NULL DEFAULT 0,
    "itemsReceived" INTEGER NOT NULL DEFAULT 0,
    "itemsNew" INTEGER NOT NULL DEFAULT 0,
    "itemsChanged" INTEGER NOT NULL DEFAULT 0,
    "itemsInvalid" INTEGER NOT NULL DEFAULT 0,
    "itemsDelivered" INTEGER NOT NULL DEFAULT 0,
    "itemsUnassigned" INTEGER NOT NULL DEFAULT 0,
    "itemsConflict" INTEGER NOT NULL DEFAULT 0,
    "itemsPending" INTEGER NOT NULL DEFAULT 0,
    "tenantsDelivered" INTEGER NOT NULL DEFAULT 0,
    "durationMs" INTEGER,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "triggeredById" INTEGER,

    CONSTRAINT "SijIngestRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SijIngestCheckpoint" (
    "accountKey" TEXT NOT NULL,
    "windowTo" TEXT NOT NULL,
    "runId" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SijIngestCheckpoint_pkey" PRIMARY KEY ("accountKey")
);

-- CreateTable
CREATE TABLE "SijInboxItem" (
    "id" SERIAL NOT NULL,
    "accountKey" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "processNumber" TEXT,
    "oabKeys" TEXT[],
    "payload" JSONB NOT NULL,
    "textHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "statusReason" TEXT,
    "deliveryAttempts" INTEGER NOT NULL DEFAULT 0,
    "deliveredTenants" INTEGER NOT NULL DEFAULT 0,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "distributedAt" TIMESTAMP(3),

    CONSTRAINT "SijInboxItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MonitoredOab_uf_number_idx" ON "MonitoredOab"("uf", "number");

-- CreateIndex
CREATE INDEX "MonitoredOab_sijStatus_idx" ON "MonitoredOab"("sijStatus");

-- CreateIndex
CREATE UNIQUE INDEX "MonitoredOab_tenantId_uf_number_key" ON "MonitoredOab"("tenantId", "uf", "number");

-- CreateIndex
CREATE INDEX "SijIngestRun_accountKey_startedAt_idx" ON "SijIngestRun"("accountKey", "startedAt");

-- CreateIndex
CREATE INDEX "SijInboxItem_status_lastSeenAt_idx" ON "SijInboxItem"("status", "lastSeenAt");

-- CreateIndex
CREATE INDEX "SijInboxItem_oabKeys_idx" ON "SijInboxItem" USING GIN ("oabKeys");

-- CreateIndex
CREATE UNIQUE INDEX "SijInboxItem_accountKey_externalId_key" ON "SijInboxItem"("accountKey", "externalId");

-- AddForeignKey
ALTER TABLE "MonitoredOab" ADD CONSTRAINT "MonitoredOab_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonitoredOab" ADD CONSTRAINT "MonitoredOab_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Parte 2 ---------------------------------------------------------------------

-- Uma ingestão em andamento por conta do fornecedor (a segunda recebe P2002 e
-- volta SKIPPED), no mesmo padrão de IntegrationSyncRun.
CREATE UNIQUE INDEX "SijIngestRun_one_running_per_account"
  ON "SijIngestRun"("accountKey") WHERE "status" = 'RUNNING';

ALTER TABLE "SijIngestRun" ADD CONSTRAINT "SijIngestRun_trigger_check"
  CHECK ("trigger" IN ('CRON', 'MANUAL', 'REDISTRIBUTE'));
ALTER TABLE "SijIngestRun" ADD CONSTRAINT "SijIngestRun_status_check"
  CHECK ("status" IN ('RUNNING', 'OK', 'PARTIAL', 'FAILED', 'SKIPPED'));

ALTER TABLE "SijInboxItem" ADD CONSTRAINT "SijInboxItem_status_check"
  CHECK ("status" IN ('PENDING', 'DELIVERED', 'UNASSIGNED', 'CONFLICT', 'INVALID', 'FAILED'));

ALTER TABLE "MonitoredOab" ADD CONSTRAINT "MonitoredOab_source_check"
  CHECK ("source" IN ('USER', 'LAWYER', 'DJEN', 'MANUAL'));
ALTER TABLE "MonitoredOab" ADD CONSTRAINT "MonitoredOab_sijStatus_check"
  CHECK ("sijStatus" IN ('NONE', 'REQUESTED', 'REGISTERED', 'ACTIVE', 'SUSPENDED'));
ALTER TABLE "MonitoredOab" ADD CONSTRAINT "MonitoredOab_oab_format_check"
  CHECK ("uf" ~ '^[A-Z]{2}$' AND "number" ~ '^[1-9][0-9]{0,6}$');
-- ACTIVE exige a conta onde a OAB foi cadastrada e quem confirmou.
ALTER TABLE "MonitoredOab" ADD CONSTRAINT "MonitoredOab_active_confirmed_check"
  CHECK ("sijStatus" <> 'ACTIVE' OR ("sijAccountKey" IS NOT NULL AND "sijActivatedAt" IS NOT NULL AND "sijActivatedBy" IS NOT NULL));
