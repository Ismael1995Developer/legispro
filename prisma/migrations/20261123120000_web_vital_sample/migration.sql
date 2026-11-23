-- Feature-046.9: Web Vitals reais (aditiva; tabela nova, sem dado de cliente).
CREATE TABLE "WebVitalSample" (
    "id" SERIAL NOT NULL,
    "page" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "rating" TEXT,
    "connection" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebVitalSample_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WebVitalSample_createdAt_idx" ON "WebVitalSample"("createdAt");
CREATE INDEX "WebVitalSample_page_metric_createdAt_idx" ON "WebVitalSample"("page", "metric", "createdAt");
