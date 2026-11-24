-- Feature-048.6 (LeadForge): acesso do escritório decidido pela LeadForge
-- (reembolso ou contratação pendente). Só coluna nova e nula: nada gravado muda
-- e o status do escritório (decisão do Master do LegisPro) fica como está.
ALTER TABLE "Tenant" ADD COLUMN "accessBlock" TEXT;
