import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireTenantPermission } from "@/lib/tenant/context";
import { getSupportContext } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { discoveryScopeWhere } from "@/lib/permissions/scope-filters";
import {
  DISCOVERY_STATUSES,
  discoverForTenant,
  listDiscoveries,
} from "@/lib/processos/discovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(DISCOVERY_STATUSES).optional(),
  page: z.coerce.number().int().positive().max(1000).optional(),
});

/**
 * GET /api/painel/processos-identificados — Etapa 3B (A4).
 *
 * Antes de listar, anda um lote limitado da varredura nas comunicações já
 * gravadas do escritório (só banco local; nada de fornecedor). No modo
 * suporte, que é somente leitura, só lista.
 */
export async function GET(req: NextRequest) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "VIEW",
    );
    const parsed = querySchema.safeParse(
      Object.fromEntries(new URL(req.url).searchParams),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Filtros inválidos" }, { status: 400 });
    }
    if (!(await getSupportContext())) {
      await discoverForTenant(tenant.tenantId);
    }
    // A5.1B: só as sugestões que a pessoa pode ver (processo no escopo,
    // ou distribuídas ao seu departamento/responsável); REVISAO e sem
    // distribuição, só quem vê tudo.
    const result = await listDiscoveries(
      tenant.tenantId,
      parsed.data,
      prisma,
      discoveryScopeWhere(scope, scopeCtx),
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
