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
import { commercialModeOf } from "@/lib/modules/read-only";

export class PublicTenantResolutionError extends Error {
  status = 404;
  constructor(message = "Site não encontrado para este domínio.") {
    super(message);
  }
}

export interface PublicTenant {
  tenantId: string;
  tenantSlug: string;
  /** A5.6: escritório em somente leitura não recebe registro novo pelo site. */
  readOnly: boolean;
}

/**
 * Texto para o visitante quando o escritório está em somente leitura. Não fala
 * de plano nem de pagamento: isso é assunto do escritório.
 */
export const PUBLIC_UNAVAILABLE_MESSAGE =
  "No momento este escritório não está recebendo solicitações pelo site. Por favor, entre em contato diretamente com o escritório.";

interface TenantBranding {
  domains?: unknown;
}

/**
 * Fase 1.2F (AUD-7) — normaliza para o MESMO formato em que um browser real
 * envia o header `Host`/`X-Forwarded-Host`: minúsculo, sem porta, sem ponto
 * final (FQDN — `example.com.` e `example.com` são o mesmo host). Nomes de
 * domínio internacionalizados já chegam em punycode (ASCII) por definição do
 * próprio protocolo HTTP — nenhuma conversão adicional é necessária ou seria
 * correta aqui.
 */
function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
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
  rawHost: string | null,
): Promise<PublicTenant> {
  if (!rawHost) throw new PublicTenantResolutionError();
  // Fase 1.2F (AUD-7) — normaliza aqui também (não só em `extractPublicHost`):
  // esta função é exportada e chamável direto por qualquer código futuro —
  // depender do chamador lembrar de normalizar antes é frágil. Idempotente
  // sobre um host já normalizado.
  const host = normalizeHost(rawHost);
  if (!host) throw new PublicTenantResolutionError();

  const tenants = await prisma.tenant.findMany({
    where: { status: "ACTIVE" },
    select: { id: true, slug: true, branding: true, entitlements: true },
  });

  const matches = tenants.filter((t) => {
    const branding = t.branding as TenantBranding | null;
    const domains = branding?.domains;
    return (
      Array.isArray(domains) &&
      domains.some((d) => typeof d === "string" && normalizeHost(d) === host)
    );
  });

  if (matches.length === 0) throw new PublicTenantResolutionError();
  if (matches.length > 1) {
    // Fase 1.2F (AUD-7) — `branding.domains` não tem unicidade estrutural
    // (é um campo Json solto, não uma coluna com `@@unique`); se dois
    // tenants ativos reivindicarem o MESMO domínio (erro de configuração,
    // nunca esperado em operação normal), a resposta correta é falhar
    // fechado — NUNCA "pegar o primeiro tenant" e arriscar servir o
    // visitante de um domínio para o tenant errado.
    console.error(
      `[public-resolution] domínio "${host}" mapeado para mais de um tenant ativo: ${matches.map((m) => m.id).join(", ")} — resolução ambígua, negando.`,
    );
    throw new PublicTenantResolutionError();
  }

  const match = matches[0];
  return {
    tenantId: match.id,
    tenantSlug: match.slug,
    readOnly: commercialModeOf(match.entitlements) === "read_only",
  };
}

/** Atalho para as rotas: extrai o host da requisição e resolve o tenant. */
export async function resolvePublicTenant(
  request: NextRequest,
): Promise<PublicTenant> {
  return resolvePublicTenantByHost(extractPublicHost(request));
}
