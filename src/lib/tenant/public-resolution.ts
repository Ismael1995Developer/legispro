/**
 * Resolução de tenant para rotas PÚBLICAS (visitante do site, sem sessão,
 * sem TenantMembership) — `src/app/api/website/**`, `crm/track`, `lawyers`.
 *
 * Diferente de `resolveTenantContext` (auth/context.ts), que resolve o
 * tenant a partir de um usuário logado: aqui não há usuário nenhum, então o
 * ÚNICO identificador confiável é o domínio pelo qual a requisição chegou —
 * NUNCA um campo do corpo da requisição (`body.tenantId` inexiste neste
 * fluxo de propósito) nem qualquer outro dado fornecido pelo visitante.
 *
 * Mapeamento domínio -> tenant fica em `Tenant.branding.domains` (campo Json
 * já existente no schema, ver prisma/schema.prisma — não exige migração
 * nova). Um domínio desconhecido ou ausente NUNCA cai para um tenant
 * default: falha fechado (ver docs/legispro/PUBLIC_TENANT_RESOLUTION.md).
 */
import { prisma } from "@/lib/prisma";
import type { NextRequest } from "next/server";

export class PublicTenantResolutionError extends Error {
  status = 404;
  constructor(message = "Site não encontrado para este domínio.") {
    super(message);
  }
}

export interface PublicTenant {
  tenantId: string;
  tenantSlug: string;
}

interface TenantBranding {
  domains?: unknown;
}

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, "");
}

/**
 * `x-forwarded-host` primeiro (o proxy/Watchtower na frente do container
 * pode reescrever `host`; ver docs/legispro/DEPLOY-CICD.md), com `host` cru
 * como fallback — nunca um header adicional controlável livremente pelo
 * cliente (ex.: nunca aceitar um `x-tenant-id` vindo do visitante).
 */
export function extractPublicHost(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-host");
  const raw = forwarded?.split(",")[0]?.trim() || request.headers.get("host");
  if (!raw) return null;
  const normalized = normalizeHost(raw);
  return normalized || null;
}

/**
 * Resolve o tenant público a partir do host. Varre os tenants ATIVOS (volume
 * esperado baixo neste estágio do produto — não justifica um índice/consulta
 * JSON dedicada) procurando `branding.domains` contendo o host normalizado.
 * Lança `PublicTenantResolutionError` (404) para host ausente, desconhecido,
 * ou tenant encontrado porém não ACTIVE — nunca escolhe um tenant "padrão".
 */
export async function resolvePublicTenantByHost(
  host: string | null,
): Promise<PublicTenant> {
  if (!host) throw new PublicTenantResolutionError();

  const tenants = await prisma.tenant.findMany({
    where: { status: "ACTIVE" },
    select: { id: true, slug: true, branding: true },
  });

  const match = tenants.find((t) => {
    const branding = t.branding as TenantBranding | null;
    const domains = branding?.domains;
    return Array.isArray(domains) && domains.some((d) => d === host);
  });

  if (!match) throw new PublicTenantResolutionError();
  return { tenantId: match.id, tenantSlug: match.slug };
}

/** Atalho para as rotas: extrai o host da requisição e resolve o tenant. */
export async function resolvePublicTenant(
  request: NextRequest,
): Promise<PublicTenant> {
  return resolvePublicTenantByHost(extractPublicHost(request));
}
