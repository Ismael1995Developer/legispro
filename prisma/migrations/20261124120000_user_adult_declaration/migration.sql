-- Feature-049 (LeadForge, ECA Digital): data de nascimento e declaração de
-- maioridade. Só colunas novas e nulas: nenhum dado gravado muda; as contas
-- anteriores completam na próxima entrada.
ALTER TABLE "User" ADD COLUMN "birthDate" DATE;
ALTER TABLE "User" ADD COLUMN "adultDeclaredAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "adultDeclarationVersion" TEXT;
