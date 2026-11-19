-- Feature-047.5: entrada de DEMONSTRACAO do afiliado (aditiva).
-- Linhas existentes sao todas de suporte do Master.
ALTER TABLE "SupportEntry" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'SUPPORT';
ALTER TABLE "SupportEntry"
  ADD CONSTRAINT "SupportEntry_kind_check" CHECK ("kind" IN ('SUPPORT', 'DEMO'));
