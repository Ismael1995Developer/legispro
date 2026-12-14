-- Agentes de IA: garantias no banco para as contas `User.kind = 'AI'`.
-- Regras: docs/legispro/AGENTES-IA.md.
--
-- Migration SOMENTE ADITIVA: duas funções e dois triggers. Nenhuma tabela ou
-- coluna muda, nenhum dado é lido, alterado ou apagado. Conta HUMAN passa
-- direto. O Prisma não faz diff de trigger, então não gera drift.

-- ===================== SQL MANUAL =====================

-- O tipo da conta é definido na criação e nunca muda. Na conta de agente, a
-- senha (aleatória, descartada na criação) também não muda, e a revogação
-- (INACTIVE) é definitiva. Vale por qualquer caminho: versão anterior da
-- aplicação num rollback, script ou SQL de suporte.
CREATE FUNCTION "legispro_ai_user_guard"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."kind" IS DISTINCT FROM OLD."kind" THEN
    RAISE EXCEPTION 'User.kind nao pode ser alterado'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD."kind" = 'AI' THEN
    IF NEW."passwordHash" IS DISTINCT FROM OLD."passwordHash" THEN
      RAISE EXCEPTION 'Agente de IA nao tem senha'
        USING ERRCODE = 'check_violation';
    END IF;
    IF OLD."status" = 'INACTIVE' AND NEW."status" IS DISTINCT FROM 'INACTIVE' THEN
      RAISE EXCEPTION 'Agente de IA revogado nao volta a ser ativado'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "User_ai_guard"
  BEFORE UPDATE ON "User"
  FOR EACH ROW EXECUTE FUNCTION "legispro_ai_user_guard"();

-- Vínculo de agente: um só, para sempre no mesmo escritório, sem cargo, sem
-- papel privilegiado, sem titularidade e sem gestor. A trava por pessoa é a
-- mesma de `lockUserMemberships` (users/repository.ts): dois vínculos criados
-- ao mesmo tempo não passam os dois.
CREATE FUNCTION "legispro_ai_membership_guard"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  user_kind TEXT;
BEGIN
  SELECT u."kind" INTO user_kind FROM "User" u WHERE u."id" = NEW."userId";
  IF user_kind IS DISTINCT FROM 'AI' THEN
    RETURN NEW;
  END IF;

  IF NEW."role" <> 'member' OR NEW."legacyRole" <> 'AUTHOR'
     OR NEW."roleId" IS NOT NULL OR NEW."managerUserId" IS NOT NULL THEN
    RAISE EXCEPTION 'Agente de IA nao recebe cargo, papel, titularidade nem gestor'
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'UPDATE' AND (NEW."tenantId" <> OLD."tenantId"
     OR NEW."userId" <> OLD."userId") THEN
    RAISE EXCEPTION 'O vinculo do agente de IA nao muda de escritorio'
      USING ERRCODE = 'check_violation';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtext('legispro:user-membership'), NEW."userId");
  IF EXISTS (
    SELECT 1 FROM "TenantMembership" m
    WHERE m."userId" = NEW."userId" AND m."id" <> NEW."id"
  ) THEN
    RAISE EXCEPTION 'Agente de IA pertence a um unico escritorio'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "TenantMembership_ai_guard"
  BEFORE INSERT OR UPDATE ON "TenantMembership"
  FOR EACH ROW EXECUTE FUNCTION "legispro_ai_membership_guard"();
