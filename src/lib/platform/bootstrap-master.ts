/**
 * Bootstrap do primeiro PLATFORM MASTER do LegisPro (Fase 1.3A) — a conta
 * que administra o tenant INTERNO da própria plataforma (`leadforge-platform`),
 * nunca a Karine nem qualquer tenant cliente. Chamado só por
 * `scripts/bootstrap-platform-master.ts` (CLI explícita), NUNCA no boot do
 * container — ver `docker-entrypoint.sh` do compose de produção (não altera
 * este fluxo) e `docs/legispro/DEPLOYMENT_VPS.md`.
 *
 * Reaproveita o RBAC existente (`src/lib/permissions/catalog.ts` +
 * `role-templates.ts`, o mesmo par usado por `prisma/seed-rbac.ts`) — não
 * inventa um segundo sistema de permissões. O Master não é uma flag nova no
 * banco (`isMaster`/`isSuperAdmin`/`role=SUPER_ADMIN` NÃO existem aqui): o
 * "Platform Admin" continua sendo só a allowlist `PLATFORM_ADMIN_USER_IDS`
 * (ver `src/lib/tenant/context.ts`, `isPlatformAdmin`) — este módulo só
 * imprime o `id` numérico para a infraestrutura colocar lá.
 *
 * Idempotente: `bootstrapPlatformMaster` identifica "Master já existe" pelo
 * e-mail (a única identidade estável fornecida por configuração). Se o User
 * já existe, retorna `MASTER_EXISTS` imediatamente — NUNCA reseta a senha,
 * nunca duplica Tenant/TenantUnit/Role/TenantMembership.
 */
import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { readFileSync } from "node:fs";
import { allPermissionPairs } from "@/lib/permissions/catalog";
import { ROLE_TEMPLATES } from "@/lib/permissions/role-templates";

export const PLATFORM_TENANT_ID = "leadforge-platform";
export const PLATFORM_TENANT_SLUG = "leadforge-platform";
export const PLATFORM_TENANT_NAME = "LeadForge Digital — LegisPro Platform";
export const PLATFORM_UNIT_NAME = "LeadForge Digital";
export const PLATFORM_ADMIN_ROLE_NAME = "Administrador";

const MIN_PASSWORD_LENGTH = 8;

export interface BootstrapMasterInput {
  name: string;
  email: string;
  password: string;
}

export type BootstrapMasterResult =
  | { status: "MASTER_CREATED"; userId: number }
  | { status: "MASTER_EXISTS"; userId: number };

/**
 * Lê a senha do Master de configuração externa — NUNCA de um literal
 * versionado. `PLATFORM_MASTER_PASSWORD_FILE` é preferido (o valor nunca
 * aparece em `docker inspect`/`ps`/histórico de shell, ao contrário de uma
 * env var); `PLATFORM_MASTER_PASSWORD` é o fallback direto. Se o arquivo foi
 * informado mas não pôde ser lido, falha — nunca cai silenciosamente para a
 * env var inline (mascararia um erro de configuração).
 */
export function readMasterPassword(
  env: Record<string, string | undefined> = process.env,
): string {
  const file = env.PLATFORM_MASTER_PASSWORD_FILE;
  if (file) {
    try {
      return readFileSync(file, "utf8").trim();
    } catch (error) {
      throw new Error(
        `Não foi possível ler PLATFORM_MASTER_PASSWORD_FILE (${file}): ${
          (error as Error).message
        }`,
      );
    }
  }
  const inline = env.PLATFORM_MASTER_PASSWORD;
  if (inline) return inline;
  throw new Error(
    "Defina PLATFORM_MASTER_PASSWORD_FILE (preferível) ou PLATFORM_MASTER_PASSWORD.",
  );
}

async function ensureTenant(prisma: PrismaClient) {
  return prisma.tenant.upsert({
    where: { id: PLATFORM_TENANT_ID },
    update: {},
    create: {
      id: PLATFORM_TENANT_ID,
      slug: PLATFORM_TENANT_SLUG,
      name: PLATFORM_TENANT_NAME,
      status: "ACTIVE",
    },
  });
}

async function ensurePrimaryUnit(prisma: PrismaClient, tenantId: string) {
  const existing = await prisma.tenantUnit.findFirst({
    where: { tenantId, isPrimary: true },
  });
  if (existing) return existing;
  return prisma.tenantUnit.create({
    data: {
      tenantId,
      name: PLATFORM_UNIT_NAME,
      isPrimary: true,
      active: true,
    },
  });
}

/**
 * Reaproveita o catálogo de permissões e o template "Administrador" já
 * existentes (mesma lógica de `prisma/seed-rbac.ts`), só que tenant-scoped.
 * Se o cargo já existe, NUNCA mexe nas permissões dele (mesma filosofia do
 * seed: preserva qualquer customização feita depois).
 */
async function ensureAdminRole(prisma: PrismaClient, tenantId: string) {
  const existing = await prisma.role.findFirst({
    where: { tenantId, name: PLATFORM_ADMIN_ROLE_NAME },
  });
  if (existing) return existing;

  const template = ROLE_TEMPLATES.find(
    (t) => t.name === PLATFORM_ADMIN_ROLE_NAME,
  );
  if (!template) {
    throw new Error(
      `Template de cargo "${PLATFORM_ADMIN_ROLE_NAME}" não encontrado em role-templates.ts.`,
    );
  }

  const pairs = allPermissionPairs();
  for (const { resource, action } of pairs) {
    await prisma.permission.upsert({
      where: { resource_action: { resource, action } },
      update: {},
      create: { resource, action },
    });
  }
  const allPermissions = await prisma.permission.findMany();
  const permissionIdByKey = new Map(
    allPermissions.map((p) => [`${p.resource}:${p.action}`, p.id]),
  );

  const role = await prisma.role.create({
    data: {
      tenantId,
      name: template.name,
      description: template.description,
      isSystem: true,
    },
  });

  for (const { resource, action } of pairs) {
    const permissionId = permissionIdByKey.get(`${resource}:${action}`);
    if (!permissionId) continue;
    await prisma.rolePermission.create({
      data: { roleId: role.id, permissionId, scope: "ALL" },
    });
  }
  return role;
}

/**
 * Cria (uma única vez) o tenant interno da plataforma, seu cargo
 * Administrador e o usuário Master, com membership `owner`. Idempotente por
 * e-mail: uma segunda chamada com o mesmo e-mail retorna `MASTER_EXISTS` sem
 * tocar em nada (nem resetar a senha).
 */
export async function bootstrapPlatformMaster(
  prisma: PrismaClient,
  input: BootstrapMasterInput,
): Promise<BootstrapMasterResult> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || !email) {
    throw new Error(
      "PLATFORM_MASTER_NAME e PLATFORM_MASTER_EMAIL são obrigatórios.",
    );
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    const membership = await prisma.tenantMembership.findFirst({
      where: { userId: existingUser.id, tenantId: PLATFORM_TENANT_ID },
      select: { id: true },
    });
    if (!membership) {
      console.warn(
        `[bootstrap-platform-master] ATENÇÃO: ${email} já existe mas não tem membership em ${PLATFORM_TENANT_ID} — verifique manualmente, nada foi alterado.`,
      );
    }
    return { status: "MASTER_EXISTS", userId: existingUser.id };
  }

  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `A senha do Master precisa ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`,
    );
  }

  const tenant = await ensureTenant(prisma);
  await ensurePrimaryUnit(prisma, tenant.id);
  const role = await ensureAdminRole(prisma, tenant.id);

  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: "ADMIN", // legado — mantém requireAdmin()/requireStaff() funcionando
        status: "ACTIVE",
        active: true,
        roleId: role.id,
        mustChangePassword: true,
      },
    });
    await tx.tenantMembership.create({
      data: {
        tenantId: tenant.id,
        userId: created.id,
        role: "owner",
        active: true,
      },
    });
    return created;
  });

  return { status: "MASTER_CREATED", userId: user.id };
}
