-- Ficha do cliente: LGPD, preferências de contato e autorizações.
-- Colunas novas com padrão: clientes antigos seguem contatáveis e sem
-- opt-in de marketing, parceiros ou tratamento registrado.
ALTER TABLE "Client" ADD COLUMN "lgpdConsent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Client" ADD COLUMN "lgpdConsentAt" TIMESTAMP(3);
ALTER TABLE "Client" ADD COLUMN "contactByEmail" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Client" ADD COLUMN "contactByWhatsapp" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Client" ADD COLUMN "contactByPhone" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Client" ADD COLUMN "marketingConsent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Client" ADD COLUMN "marketingConsentAt" TIMESTAMP(3);
ALTER TABLE "Client" ADD COLUMN "shareWithPartners" BOOLEAN NOT NULL DEFAULT false;
