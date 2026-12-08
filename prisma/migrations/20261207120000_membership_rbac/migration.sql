-- PR 1A — RBAC por escritório: fundação de dados.
-- Plano e regras: docs/legispro/RBAC_POR_ESCRITORIO.md.
--
-- Migration SOMENTE ADITIVA: nenhum DROP, nenhuma troca de tipo, nenhum
-- UPDATE/DELETE de dados. Os vínculos existentes nascem `rbacStatus =
-- 'PENDING'` e `legacyRole = 'AUTHOR'`; quem os preenche é o backfill
-- idempotente `scripts/organizacao/backfill-rbac-vinculos.ts`. Nada passa a
-- ler estas colunas nesta etapa (a autorização continua em `User`).
--
-- Parte 1 (até "SQL MANUAL"): gerada por `prisma migrate diff` a partir do
-- schema.prisma, sem edição. Parte 2: CHECKs que o DSL do Prisma não
-- expressa (Prisma não faz diff de CHECK, então não gera drift).

-- AlterTable
ALTER TABLE "TenantMembership" ADD COLUMN     "legacyRole" TEXT NOT NULL DEFAULT 'AUTHOR',
ADD COLUMN     "managerUserId" INTEGER,
ADD COLUMN     "primaryDepartmentId" INTEGER,
ADD COLUMN     "rbacReviewReason" TEXT,
ADD COLUMN     "rbacStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "rbacSyncedAt" TIMESTAMP(3),
ADD COLUMN     "roleId" INTEGER;

-- AlterTable
ALTER TABLE "UserPermissionOverride" ADD COLUMN     "membershipId" TEXT;

-- CreateIndex
CREATE INDEX "TenantMembership_roleId_idx" ON "TenantMembership"("roleId");

-- CreateIndex
CREATE INDEX "TenantMembership_primaryDepartmentId_idx" ON "TenantMembership"("primaryDepartmentId");

-- CreateIndex
CREATE INDEX "TenantMembership_managerUserId_idx" ON "TenantMembership"("managerUserId");

-- CreateIndex
CREATE INDEX "TenantMembership_rbacStatus_idx" ON "TenantMembership"("rbacStatus");

-- CreateIndex
CREATE UNIQUE INDEX "UserPermissionOverride_membershipId_permissionId_key" ON "UserPermissionOverride"("membershipId", "permissionId");

-- AddForeignKey
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_primaryDepartmentId_fkey" FOREIGN KEY ("primaryDepartmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_managerUserId_fkey" FOREIGN KEY ("managerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPermissionOverride" ADD CONSTRAINT "UserPermissionOverride_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "TenantMembership"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ===================== SQL MANUAL =====================
-- Vocabulário fechado: qualquer outro valor é erro de código.
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_legacyRole_check"
  CHECK ("legacyRole" IN ('ADMIN', 'LAWYER', 'AUTHOR'));
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_rbacStatus_check"
  CHECK ("rbacStatus" IN ('PENDING', 'ACTIVE', 'REVIEW'));
