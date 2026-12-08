/**
 * Fase 1.2 — Tenant Context. Resolve QUAL tenant um usuário autenticado está
 * operando, sempre a partir de `TenantMembership` no servidor — nunca de
 * `tenantId` vindo do corpo/query/header da requisição (ver
 * docs/legispro/MULTITENANCY_SECURITY.md, regra nº 1).
 *
 * EVOLUI `requireAuth`/`requirePermission` (src/lib/auth.ts), não os
 * substitui — este módulo importa e reaproveita os dois, mais
 * `getDepartmentPeerIds`/`ScopeContext` já existentes em `permissions/**`.
 * Nenhum segundo sistema de autenticação.
 *
 * AVISO DE SEQUENCIAMENTO: `resolveTenantContext` só encontra alguma coisa
 * depois que a migration da Fase 1.1 + o backfill (scripts/legispro-
 * migration/**) rodarem contra o banco de verdade. Hoje isso só aconteceu no
 * banco PARALELO — em produção/dev normal, `TenantMembership` está vazia, e
 * qualquer rota que passe a exigir `requireTenant()`/`requireTenantPermission`
 * vai negar acesso a todo mundo até essa migration ser aplicada lá. Por isso
 * nenhuma rota deve ser migrada para essas funções antes desse pré-requisito
 * (ver docs/legispro/FASE_1_2_EXECUCAO.md).
 */

import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  requireAuth,
  authorizeInTenant,
  AuthError,
  type CurrentUser,
} from "@/lib/auth";
import { readSupportClaim } from "@/lib/platform/support-session";
import { supportSessionAllows } from "@/lib/platform/support-access";
import {
  assertResourceEnabled,
  parseEntitlements,
  type TenantModules,
} from "@/lib/modules/entitlements";
import { MUTATION_HEADER, PATH_HEADER } from "@/lib/modules/read-only-headers";
import {
  assertActionAllowed,
  assertRequestAllowed,
  commercialModeOf,
  TenantReadOnlyError,
} from "@/lib/modules/read-only";
import { scopeContextFor } from "@/lib/permissions/repository";
import {
  ACTIVE_TENANT_COOKIE,
  chooseActiveMembership,
  readActiveTenantHint,
} from "./active-membership";
import type { ScopeContext } from "@/lib/permissions/scope-filters";
import type {
  PermissionAction,
  PermissionScope,
} from "@/lib/permissions/catalog";

export interface TenantContext {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  membershipId: string;
  /** "owner" | "member" — administra a CONTA do tenant (billing/membros),
   * não confundir com RBAC granular (Role/RolePermission) — ver
   * docs/legispro/MULTITENANCY_SECURITY.md, seção 4. */
  membershipRole: string;
  /** Módulos do plano do tenant; `null` = sem plano registrado (todos). */
  modules: TenantModules;
  /** A5.6: plano em somente leitura (decidido pela LeadForge). */
  readOnly: boolean;
}

export interface MembershipOption {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
}

/** Lançado quando o usuário pertence a >1 tenant ativo e nenhum cookie de
 * seleção válido foi encontrado — o cliente precisa chamar
 * POST /api/auth/switch-tenant antes de repetir a requisição original. */
export class TenantSelectionRequiredError extends AuthError {
  memberships: MembershipOption[];
  constructor(memberships: MembershipOption[]) {
    super("Selecione um workspace (tenant) para continuar.", 409);
    this.memberships = memberships;
  }
}

type MembershipRow = {
  id: string;
  tenantId: string;
  role: string;
  tenant: { id: string; slug: string; name: string; entitlements?: unknown };
};

function toTenantContext(m: MembershipRow): TenantContext {
  return {
    tenantId: m.tenant.id,
    tenantSlug: m.tenant.slug,
    tenantName: m.tenant.name,
    membershipId: m.id,
    membershipRole: m.role,
    modules: parseEntitlements(m.tenant.entitlements),
    readOnly: commercialModeOf(m.tenant.entitlements) === "read_only",
  };
}

/** Busca sempre fresca no banco (mesmo princípio de `getCurrentUser()` em
 * auth.ts) — sem cache, para nunca operar com uma membership já revogada. */
async function findActiveMemberships(userId: number): Promise<MembershipRow[]> {
  return prisma.tenantMembership.findMany({
    where: { userId, active: true, tenant: { status: "ACTIVE" } },
    select: {
      id: true,
      tenantId: true,
      role: true,
      tenant: {
        select: { id: true, slug: true, name: true, entitlements: true },
      },
    },
  });
}

/**
 * Resolve o tenant ativo do usuário. Regra (Fase 1.2B):
 * - 0 memberships ativos → 403 (usuário sem workspace).
 * - 1 membership ativo → seleciona automaticamente.
 * - >1 → usa o cookie `active_tenant_id` como DICA, mas só aceita se ele
 *   corresponder a uma membership REAL do usuário; sem cookie válido, exige
 *   seleção explícita (`TenantSelectionRequiredError`).
 */
export async function resolveTenantContext(
  subject: number | TenantSubject,
): Promise<TenantContext> {
  const userId = typeof subject === "number" ? subject : subject.id;
  const tenant = await resolveTenantContextUnguarded(userId);
  // PR 1B: o papel e as permissões de `CurrentUser` valem só no escritório
  // que `getCurrentUser` escolheu. Se a resolução aqui chegar a outro (o
  // vínculo mudou entre as duas leituras), nada é autorizado com o papel
  // errado: a requisição para e o cliente recarrega.
  if (typeof subject !== "number" && subject.tenantId !== tenant.tenantId) {
    throw new AuthError(
      "O escritório ativo mudou. Recarregue a página e tente de novo.",
      409,
    );
  }
  // A5.6: somente leitura no servidor, para toda rota que resolve o escritório.
  if (tenant.readOnly) assertRequestAllowed(tenant, await requestWriteInfo());
  return tenant;
}

/** Quem pede o escritório: `CurrentUser` serve (o `tenantId` é conferido). */
export interface TenantSubject {
  id: number;
  tenantId: string | null;
}

/**
 * A5.6: para rota que só exige login e não usa o escritório (upload de imagem).
 * Recusa se o escritório ativo está em somente leitura; quem não tem escritório
 * (equipe da plataforma) segue.
 */
export async function assertActiveTenantWritable(
  userId: number,
): Promise<void> {
  try {
    await resolveTenantContext(userId);
  } catch (error) {
    if (
      error instanceof AuthError &&
      error.status === 403 &&
      !(error instanceof TenantReadOnlyError)
    ) {
      return;
    }
    throw error;
  }
}

/** Método/caminho repassados pelo middleware (que sempre os sobrescreve). */
async function requestWriteInfo(): Promise<{
  mutation: boolean;
  pathname: string | null;
}> {
  try {
    const h = await headers();
    return {
      mutation: h.get(MUTATION_HEADER) === "1",
      pathname: h.get(PATH_HEADER),
    };
  } catch {
    // Fora de uma requisição (script, teste): não há método a conferir.
    return { mutation: false, pathname: null };
  }
}

async function resolveTenantContextUnguarded(
  userId: number,
): Promise<TenantContext> {
  // Modo suporte (Feature-030): o escritório vem da sessão assinada e só vale
  // para quem a entrada gravada aceita (Master da plataforma ou, na
  // demonstração da 047.5, o visitante dela). Nunca de cookie/corpo/header.
  const support = await readSupportClaim();
  if (support) {
    if (!(await supportSessionAllows(userId, support))) {
      throw new AuthError("Sessão de suporte inválida.", 403);
    }
    const tenant = await prisma.tenant.findFirst({
      where: { id: support.tenantId, status: "ACTIVE" },
      select: { id: true, slug: true, name: true, entitlements: true },
    });
    if (!tenant) throw new AuthError("Escritório indisponível.", 403);
    return {
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
      membershipId: `support:${support.entryId}`,
      membershipRole: "support",
      modules: parseEntitlements(tenant.entitlements),
      readOnly: commercialModeOf(tenant.entitlements) === "read_only",
    };
  }

  const memberships = await findActiveMemberships(userId);
  // Mesma regra de `getCurrentUser` (tenant/active-membership.ts).
  const choice = chooseActiveMembership(
    memberships,
    memberships.length > 1 ? await readActiveTenantHint() : undefined,
  );
  if (choice.kind === "one") return toTenantContext(choice.membership);
  if (choice.kind === "none") {
    throw new AuthError("Usuário sem nenhum workspace (tenant) ativo.", 403);
  }
  throw new TenantSelectionRequiredError(
    choice.memberships.map((m) => ({
      tenantId: m.tenant.id,
      tenantSlug: m.tenant.slug,
      tenantName: m.tenant.name,
    })),
  );
}

/** Grava a escolha de tenant ativo (só chamado depois de validar a
 * membership no servidor — nunca a partir de um tenantId não verificado). */
export async function setActiveTenantCookie(tenantId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_TENANT_COOKIE, tenantId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearActiveTenantCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_TENANT_COOKIE);
}

/** `requireAuth()` + resolução de tenant — para rotas que precisam de tenant
 * mas não de uma permissão de recurso específica. */
export async function requireTenant(): Promise<{
  user: CurrentUser;
  tenant: TenantContext;
}> {
  const user = await requireAuth();
  const tenant = await resolveTenantContext(user);
  return { user, tenant };
}

/**
 * Ponto de entrada único para rotas de recurso tenant-aware — substitui o
 * padrão repetido em ~40 rotas de:
 *   const { user, scope } = await requirePermission(resource, action);
 *   const ctx: ScopeContext = { userId: user.id, departmentPeerIds: ... };
 * por uma única chamada que também resolve o tenant. `requirePermission`
 * (RBAC) não é alterado — só reaproveitado.
 */
export async function requireTenantPermission(
  resource: string,
  action: PermissionAction,
): Promise<{
  user: CurrentUser;
  scope: PermissionScope;
  tenant: TenantContext;
  scopeCtx: ScopeContext;
}> {
  // PR 1B: resolve o escritório ANTES de calcular permissões, e calcula as
  // permissões NELE (vínculo daquele escritório).
  const user = await requireAuth();
  const tenant = await resolveTenantContext(user);
  const scope = await authorizeInTenant(user, resource, action);
  assertResourceEnabled(tenant.modules, resource);
  assertActionAllowed(tenant, action);
  const scopeCtx: ScopeContext = await scopeContextFor(
    user.id,
    scope,
    tenant.tenantId,
  );
  return { user, scope, tenant, scopeCtx };
}

export { isPlatformAdmin } from "@/lib/platform/admins";
