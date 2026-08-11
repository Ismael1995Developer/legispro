/**
 * Seed do sistema de RBAC (Administração → Usuários).
 *
 * Idempotente — seguro rodar de novo (upsert em tudo). Faz 3 coisas:
 *  1. Semeia o catálogo de permissões (RESOURCE:ACTION) a partir de
 *     `src/lib/permissions/catalog.ts`.
 *  2. Semeia os 8 cargos do sistema (7 presets + "Editor do Blog", a ponte
 *     de compatibilidade do antigo AUTHOR) e seus templates de permissão.
 *  3. Semeia os 5 departamentos iniciais (Épico 14).
 *  4. Faz backfill de `User.roleId`/`status` para os usuários EXISTENTES, a
 *     partir do `role`/`active` legados — nunca muda o comportamento deles,
 *     só preenche o novo sistema em paralelo (Épico 59).
 *
 * Executado por: `npm run db:seed-rbac`. Rodar uma vez após a migration
 * `add_rbac_roles_departments` — inclusive em staging/produção.
 */
import { PrismaClient } from "@prisma/client";
import { allPermissionPairs } from "../src/lib/permissions/catalog";
import { ROLE_TEMPLATES } from "../src/lib/permissions/role-templates";

const prisma = new PrismaClient();

const INITIAL_DEPARTMENTS = [
  { name: "Advocacia", code: "ADVOCACIA" },
  { name: "Financeiro", code: "FINANCEIRO" },
  { name: "Comercial", code: "COMERCIAL" },
  { name: "Administrativo", code: "ADMINISTRATIVO" },
  { name: "Atendimento", code: "ATENDIMENTO" },
];

async function seedPermissions() {
  const pairs = allPermissionPairs();
  for (const { resource, action } of pairs) {
    await prisma.permission.upsert({
      where: { resource_action: { resource, action } },
      update: {},
      create: { resource, action },
    });
  }
  console.log(`✅ Permissões: ${pairs.length} semeadas/confirmadas.`);
}

async function seedRoles() {
  const allPermissions = await prisma.permission.findMany();
  const permissionIdByKey = new Map(
    allPermissions.map((p) => [`${p.resource}:${p.action}`, p.id]),
  );

  for (const template of ROLE_TEMPLATES) {
    const role = await prisma.role.upsert({
      where: { name: template.name },
      update: { description: template.description, isSystem: true },
      create: {
        name: template.name,
        description: template.description,
        isSystem: true,
      },
    });

    // Administrador: acesso total — todas as permissões, escopo ALL.
    const grants =
      template.name === "Administrador"
        ? allPermissionPairs().map((p) => ({
            resource: p.resource,
            actions: [p.action],
            scope: "ALL" as const,
          }))
        : template.grants;

    for (const grant of grants) {
      for (const action of grant.actions) {
        const permissionId = permissionIdByKey.get(
          `${grant.resource}:${action}`,
        );
        if (!permissionId) continue;
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: { scope: grant.scope ?? "ALL" },
          create: {
            roleId: role.id,
            permissionId,
            scope: grant.scope ?? "ALL",
          },
        });
      }
    }
    console.log(`✅ Cargo "${template.name}" semeado (id ${role.id}).`);
  }
}

async function seedDepartments() {
  for (const dept of INITIAL_DEPARTMENTS) {
    await prisma.department.upsert({
      where: { code: dept.code },
      update: {},
      create: dept,
    });
  }
  console.log(
    `✅ Departamentos: ${INITIAL_DEPARTMENTS.length} semeados/confirmados.`,
  );
}

/** Preenche roleId/status dos usuários existentes a partir do role/active
 * legados — nunca altera role/active em si (ver auth.ts sobre a sincronia). */
async function backfillExistingUsers() {
  const roles = await prisma.role.findMany({
    where: { isSystem: true },
    select: { id: true, name: true },
  });
  const roleIdByName = new Map(roles.map((r) => [r.name, r.id]));

  const adminRoleId = roleIdByName.get("Administrador");
  const lawyerRoleId = roleIdByName.get("Advogado");
  const authorBackfillRoleId = roleIdByName.get("Editor do Blog");

  const users = await prisma.user.findMany({
    where: { roleId: null },
    select: { id: true, role: true, active: true },
  });

  let updated = 0;
  for (const user of users) {
    const roleId =
      user.role === "ADMIN"
        ? adminRoleId
        : user.role === "LAWYER"
          ? lawyerRoleId
          : authorBackfillRoleId;
    if (!roleId) continue;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        roleId,
        status: user.active ? "ACTIVE" : "INACTIVE",
      },
    });
    updated++;
  }
  console.log(
    `✅ Backfill: ${updated} usuário(s) existente(s) associados a um cargo.`,
  );
}

async function main() {
  await seedPermissions();
  await seedRoles();
  await seedDepartments();
  await backfillExistingUsers();
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
