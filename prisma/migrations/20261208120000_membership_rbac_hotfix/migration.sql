-- Hotfix do PR 1A — remover um vínculo não pode mexer nas exceções de
-- permissão que valem em outro escritório, exceção de vínculo removido nunca
-- volta a conceder, e um vínculo inativo não volta sozinho com o RBAC de
-- antes. Regras: docs/legispro/RBAC_POR_ESCRITORIO.md.
--
-- A migration 20261207120000_membership_rbac (já publicada) não é editada.
-- Nenhum dado existente é apagado nem alterado aqui: só a ação da FK, uma
-- coluna nova anulável, uma tabela de histórico, um CHECK e três triggers.
-- Nenhuma constraint é desligada.
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff`, sem edição.
-- Parte 2: CHECK e triggers que o DSL do Prisma não expressa (Prisma não
-- faz diff deles, então não geram drift).

-- DropForeignKey
ALTER TABLE "UserPermissionOverride" DROP CONSTRAINT "UserPermissionOverride_membershipId_fkey";

-- AlterTable
ALTER TABLE "UserPermissionOverride" ADD COLUMN     "detachedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "UserPermissionOverrideArchive" (
    "id" SERIAL NOT NULL,
    "overrideId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "permissionId" INTEGER NOT NULL,
    "effect" TEXT NOT NULL,
    "scope" TEXT,
    "reason" TEXT,
    "grantedById" INTEGER,
    "grantedAt" TIMESTAMP(3) NOT NULL,
    "membershipId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserPermissionOverrideArchive_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserPermissionOverrideArchive_userId_idx" ON "UserPermissionOverrideArchive"("userId");

-- CreateIndex
CREATE INDEX "UserPermissionOverrideArchive_tenantId_idx" ON "UserPermissionOverrideArchive"("tenantId");

-- AddForeignKey
ALTER TABLE "UserPermissionOverride" ADD CONSTRAINT "UserPermissionOverride_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "TenantMembership"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ===================== SQL MANUAL =====================

-- Só DENY fica desvinculado na tabela, e linha desvinculada não tem vínculo.
-- Um ALLOW desvinculado concederia de novo a qualquer leitura por pessoa
-- (inclusive a da imagem anterior, num rollback).
ALTER TABLE "UserPermissionOverride" ADD CONSTRAINT "UserPermissionOverride_detached_check"
  CHECK ("detachedAt" IS NULL OR ("membershipId" IS NULL AND "effect" = 'DENY'));

-- Remover um vínculo (por qualquer caminho):
-- - ALLOW daquele vínculo sai da tabela e vai para o histórico;
-- - DENY fica, desvinculado pela FK (SET NULL) e marcado pelo trigger
--   abaixo: continua restringindo, então a remoção nunca amplia o acesso.
CREATE FUNCTION "legispro_membership_archive_overrides"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "UserPermissionOverrideArchive"
    ("overrideId", "userId", "permissionId", "effect", "scope", "reason",
     "grantedById", "grantedAt", "membershipId", "tenantId")
  SELECT o."id", o."userId", o."permissionId", o."effect", o."scope",
         o."reason", o."grantedById", o."createdAt", OLD."id", OLD."tenantId"
  FROM "UserPermissionOverride" o
  WHERE o."membershipId" = OLD."id" AND o."effect" <> 'DENY';

  DELETE FROM "UserPermissionOverride"
  WHERE "membershipId" = OLD."id" AND "effect" <> 'DENY';
  RETURN OLD;
END;
$$;

CREATE TRIGGER "TenantMembership_archive_overrides"
  BEFORE DELETE ON "TenantMembership"
  FOR EACH ROW EXECUTE FUNCTION "legispro_membership_archive_overrides"();

-- Desvincular é para sempre. Vale também para o SET NULL da FK (a ação
-- referencial é um UPDATE na linha, e dispara este trigger):
-- - perdeu o vínculo → grava `detachedAt` (o CHECK recusa se for ALLOW);
-- - já desvinculada → nenhum UPDATE devolve um vínculo nem limpa a marca
--   (backfill antigo, script ou SQL manual seguem sem erro, mas sem efeito).
CREATE FUNCTION "legispro_override_detach"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."detachedAt" IS NOT NULL THEN
    NEW."membershipId" := NULL;
    NEW."detachedAt" := OLD."detachedAt";
  ELSIF OLD."membershipId" IS NOT NULL AND NEW."membershipId" IS NULL THEN
    NEW."detachedAt" := COALESCE(NEW."detachedAt", CURRENT_TIMESTAMP);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "UserPermissionOverride_detach"
  BEFORE UPDATE ON "UserPermissionOverride"
  FOR EACH ROW EXECUTE FUNCTION "legispro_override_detach"();

-- Vínculo inativo que volta a ficar ativo, por qualquer caminho, volta
-- RESTRITO (`REVIEW`): o RBAC de antes só vale de novo depois da revisão
-- de um administrador do escritório (edição, auditada pela aplicação).
CREATE FUNCTION "legispro_membership_reactivation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."active" IS FALSE AND NEW."active" IS TRUE THEN
    NEW."rbacStatus" := 'REVIEW';
    NEW."rbacReviewReason" := 'VINCULO_REATIVADO';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "TenantMembership_reactivation"
  BEFORE UPDATE ON "TenantMembership"
  FOR EACH ROW EXECUTE FUNCTION "legispro_membership_reactivation"();
