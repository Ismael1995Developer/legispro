import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ensureAdminRole, ensurePrimaryUnit } from "./bootstrap-master";
import { ensureTenantPipelines } from "@/lib/acoes/pipeline-seed";
import type { ModuleKey } from "@/lib/modules/catalog";

/**
 * Feature-024 — provisão de escritório (tenant) pela ponte com o LeadForge.
 *
 * Idempotente por `slug`: repetir a chamada não duplica nada nem troca a senha
 * do titular. Regras de segurança:
 * - o e-mail do titular que já existe em OUTRO escritório (ou sem vínculo com
 *   este) NÃO é anexado a ele — `OWNER_EMAIL_CONFLICT`, nada é alterado;
 * - a senha temporária só existe na resposta desta função (para o e-mail de
 *   boas-vindas) e nunca é gravada em claro; a primeira entrada exige troca.
 */

export interface ProvisionTenantInput {
  slug: string;
  name: string;
  modules: ModuleKey[];
  owner: { name: string; email: string };
}

export type ProvisionTenantResult =
  | {
      status: "PROVISIONED";
      tenantId: string;
      tenantCreated: boolean;
      ownerCreated: boolean;
      /** Só quando o titular foi criado agora. */
      ownerTempPassword: string | null;
    }
  | { status: "OWNER_EMAIL_CONFLICT" }
  | { status: "SLUG_TAKEN" };

function generateTempPassword(): string {
  return randomBytes(9).toString("base64url");
}

export async function provisionTenant(
  prisma: PrismaClient,
  input: ProvisionTenantInput,
): Promise<ProvisionTenantResult> {
  const email = input.owner.email.trim().toLowerCase();
  const name = input.name.trim();
  const ownerName = input.owner.name.trim();
  const modules = Array.from(new Set<string>(["essencial", ...input.modules]));

  const existingTenant = await prisma.tenant.findUnique({
    where: { slug: input.slug },
    select: { id: true, status: true },
  });
  // Escritório existente e cancelado/suspenso não é reativado por esta rota.
  if (existingTenant && existingTenant.status !== "ACTIVE") {
    return { status: "SLUG_TAKEN" };
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    const member = existingTenant
      ? await prisma.tenantMembership.findFirst({
          where: {
            tenantId: existingTenant.id,
            userId: existingUser.id,
            active: true,
            role: "owner",
          },
          select: { id: true },
        })
      : null;
    if (!member) return { status: "OWNER_EMAIL_CONFLICT" };
  }

  const tenant = existingTenant
    ? await prisma.tenant.update({
        where: { id: existingTenant.id },
        data: { entitlements: { modules } },
        select: { id: true },
      })
    : await prisma.tenant.create({
        data: {
          slug: input.slug,
          name,
          status: "ACTIVE",
          entitlements: { modules },
        },
        select: { id: true },
      });

  await ensurePrimaryUnit(prisma, tenant.id, name);
  // Fluxos e etapas do Kanban de Ações do escritório (idempotente).
  await ensureTenantPipelines(prisma, tenant.id);

  if (existingUser) {
    return {
      status: "PROVISIONED",
      tenantId: tenant.id,
      tenantCreated: !existingTenant,
      ownerCreated: false,
      ownerTempPassword: null,
    };
  }

  const role = await ensureAdminRole(prisma, tenant.id);
  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: ownerName,
          email,
          passwordHash,
          role: "ADMIN",
          status: "ACTIVE",
          active: true,
          roleId: role.id,
          mustChangePassword: true,
        },
        select: { id: true },
      });
      await tx.tenantMembership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          role: "owner",
          active: true,
        },
      });
    });
  } catch (error) {
    // Corrida: outra chamada criou o titular entre a checagem e a gravação.
    if ((error as { code?: string }).code === "P2002") {
      return { status: "OWNER_EMAIL_CONFLICT" };
    }
    throw error;
  }

  return {
    status: "PROVISIONED",
    tenantId: tenant.id,
    tenantCreated: !existingTenant,
    ownerCreated: true,
    ownerTempPassword: tempPassword,
  };
}
