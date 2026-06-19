-- CreateTable
CREATE TABLE "SystemOption" (
    "id" SERIAL NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SystemOption_kind_active_idx" ON "SystemOption"("kind", "active");

-- CreateIndex
CREATE UNIQUE INDEX "SystemOption_kind_value_key" ON "SystemOption"("kind", "value");

