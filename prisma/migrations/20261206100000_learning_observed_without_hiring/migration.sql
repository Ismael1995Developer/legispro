-- Guia Inteligente: distingue a primeira contratação após o teste de uma
-- assinatura antiga que passa a receber `hiring`. Aditiva: coluna nullable.
-- AlterTable
ALTER TABLE "TenantLearningState" ADD COLUMN     "observedWithoutHiringAt" TIMESTAMP(3);
