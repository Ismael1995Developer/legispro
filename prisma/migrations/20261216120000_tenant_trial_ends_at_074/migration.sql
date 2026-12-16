-- Feature-074 (LeadForge): fim do teste grátis informado pela ponte, para o
-- painel mostrar "Teste até ...". Aditiva e nula: escritório existente fica
-- sem aviso até a próxima sincronização.
ALTER TABLE "Tenant" ADD COLUMN "trialEndsAt" TIMESTAMP(3);
