-- Histórico de ocupação do LegisPro. Sem dado de pessoa ou de escritório.
CREATE TABLE "CapacitySample" (
    "id" SERIAL NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "online" INTEGER NOT NULL,
    "configuredCeiling" INTEGER NOT NULL,
    "memoryRatio" DOUBLE PRECISION NOT NULL,
    "cpuRatio" DOUBLE PRECISION,
    "eventLoopMs" INTEGER NOT NULL,

    CONSTRAINT "CapacitySample_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CapacitySample_checkedAt_idx" ON "CapacitySample"("checkedAt");
