import { applyBridgeEntitlements } from "@/lib/modules/bridge-sync";
import type { CommercialMode } from "@/lib/modules/read-only";
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ensureAdminRole, ensurePrimaryUnit } from "./bootstrap-master";
import { ensureTenantPipelines } from "@/lib/acoes/pipeline-seed";
import {
  ensureDefaultFinancialCategories,
  ensureDefaultPaymentMethods,
} from "@/lib/config/options-repository";
import type { ModuleKey } from "@/lib/modules/catalog";
import type { FeatureKey, PlanLimits } from "@/lib/modules/entitlements";
import { ensurePrimaryDepartment } from "@/lib/organizacao/departamentos";
import { membershipRbacData } from "@/lib/permissions/membership-rbac";

/**
 * Feature-024 — provisão de escritório (tenant) pela ponte com o LeadForge.
 *
 * Idempotente por `slug`: repetir a chamada não duplica nada nem troca a senha
 * do titular. Regras de segurança:
 * - o e-mail do titular que já existe em OUTRO escritório (ou sem vínculo com
 *   este) NÃO é anexado a ele — `OWNER_EMAIL_CONFLICT`, nada é alterado;
 * - o titular sem senha na LeadForge entra pela ponte com passwordHash nulo.
 * - no fluxo tradicional, o titular novo nasce com uma senha aleatória que ninguém conhece (nem esta
 *   função a devolve): ele define a própria pelo link de uso único do e-mail de
 *   boas-vindas (`issueSetPasswordLink`). `mustChangePassword` fica ligado até
 *   lá, por garantia.
 */

export interface ProvisionTenantInput {
  slug: string;
  name: string;
  modules: ModuleKey[];
  owner: {
    passwordless?: boolean;
    name: string;
    email: string;
    /**
     * Feature-049 (ECA Digital): o titular já declarou maioridade na
     * LeadForge (momento e versão; a data de nascimento não vem). Ausente =
     * declara na primeira entrada.
     */
    adultDeclaredAt?: Date;
    adultDeclarationVersion?: string;
  };
  /**
   * A5.6: instante em que a LeadForge calculou este direito. Envio mais
   * antigo que o gravado não sobrescreve (fora de ordem). Ausente = ponte
   * antiga, vale como sempre valeu.
   */
  syncedAt?: Date | null;
  /** A5.6: `read_only` quando a LeadForge decidiu somente leitura. */
  mode?: CommercialMode;
  /** Cotas do plano: OABs, usuários, agentes, armazenamento e processos. */
  limits?: PlanLimits;
  /** Recursos avulsos ligados (ex.: `ai_connect`); ausente = nenhum. */
  features?: FeatureKey[];
}

export type ProvisionTenantResult =
  | {
      status: "PROVISIONED";
      tenantId: string;
      tenantCreated: boolean;
      ownerCreated: boolean;
      /**
       * A5.6: o envio era mais antigo que o gravado e não mudou os direitos.
       * Quem chama também não aplica acesso, contratação nem orientações dele.
       */
      stale: boolean;
      /** Só quando o titular foi criado agora (para emitir o link). */
      ownerUserId: number | null;
    }
  | { status: "OWNER_EMAIL_CONFLICT" }
  | { status: "SLUG_TAKEN" };

/** Senha inutilizável por quem não tem o link: 256 bits, descartada aqui. */
function generateUnknownPassword(): string {
  return randomBytes(32).toString("base64url");
}

export async function provisionTenant(
  prisma: PrismaClient,
  input: ProvisionTenantInput,
): Promise<ProvisionTenantResult> {
  const email = input.owner.email.trim().toLowerCase();
  const name = input.name.trim();
  const ownerName = input.owner.name.trim();
  const modules = Array.from(new Set<string>(["essencial", ...input.modules]));
  const entitlements = {
    modules,
    ...(input.limits && Object.keys(input.limits).length > 0
      ? { limits: input.limits as Record<string, number> }
      : {}),
    ...(input.features?.length ? { features: input.features } : {}),
    ...(input.mode === "read_only" ? { mode: "read_only" as const } : {}),
    ...(input.syncedAt ? { sync: { at: input.syncedAt.toISOString() } } : {}),
  };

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
    ? await prisma
        .$transaction((tx) =>
          applyBridgeEntitlements(tx, {
            tenantId: existingTenant.id,
            next: {
              modules,
              limits: input.limits,
              features: input.features,
            },
            mode: input.mode,
            syncedAt: input.syncedAt ?? null,
            source: "provision",
          }),
        )
        .then((outcome) => ({
          id: existingTenant.id,
          stale: outcome === "stale",
        }))
    : {
        stale: false,
        ...(await prisma.tenant.create({
          data: {
            slug: input.slug,
            name,
            status: "ACTIVE",
            entitlements,
          },
          select: { id: true },
        })),
      };

  await ensurePrimaryUnit(prisma, tenant.id, name);
  // A5.1A: todo escritório nasce com um departamento principal (idempotente).
  await ensurePrimaryDepartment(prisma, tenant.id);
  // Fluxos e etapas do Kanban de Ações do escritório (idempotente).
  await ensureTenantPipelines(prisma, tenant.id);
  await ensureDefaultFinancialCategories(prisma, tenant.id);
  await ensureDefaultPaymentMethods(prisma, tenant.id);

  if (existingUser) {
    // Feature-049: titular que declarou na LeadForge depois da criação
    // converge aqui (a ponte ressincroniza); nunca sobrescreve declaração.
    if (input.owner.adultDeclaredAt) {
      await prisma.user.updateMany({
        where: { id: existingUser.id, adultDeclaredAt: null },
        data: {
          adultDeclaredAt: input.owner.adultDeclaredAt,
          adultDeclarationVersion: input.owner.adultDeclarationVersion ?? null,
        },
      });
    }
    return {
      status: "PROVISIONED",
      tenantId: tenant.id,
      tenantCreated: !existingTenant,
      stale: tenant.stale,
      ownerCreated: false,
      ownerUserId: null,
    };
  }

  const role = await ensureAdminRole(prisma, tenant.id);
  const passwordHash = input.owner.passwordless
    ? null
    : await bcrypt.hash(generateUnknownPassword(), 10);
  let ownerUserId: number;
  try {
    ownerUserId = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: ownerName,
          email,
          passwordHash,
          role: "ADMIN",
          status: "ACTIVE",
          active: true,
          roleId: role.id,
          mustChangePassword: passwordHash !== null,
          ...(input.owner.adultDeclaredAt
            ? {
                adultDeclaredAt: input.owner.adultDeclaredAt,
                adultDeclarationVersion:
                  input.owner.adultDeclarationVersion ?? null,
              }
            : {}),
        },
        select: { id: true },
      });
      await tx.tenantMembership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          role: "owner",
          active: true,
          // PR 1A: RBAC deste escritório no vínculo (escrita dupla).
          ...membershipRbacData({
            roleId: role.id,
            legacyRole: "ADMIN",
            primaryDepartmentId: null,
            managerUserId: null,
          }),
        },
      });
      return user.id;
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
    stale: tenant.stale,
    ownerCreated: true,
    ownerUserId,
  };
}
