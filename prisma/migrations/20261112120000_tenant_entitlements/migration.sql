-- Feature-024.4: módulos do plano por tenant (`{ "modules": [...] }`).
-- NULL = tenant sem plano registrado (todos os módulos). Coluna nova e
-- anulável: compatível com os dados já gravados.
ALTER TABLE "Tenant" ADD COLUMN "entitlements" JSONB;
