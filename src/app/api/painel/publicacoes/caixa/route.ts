import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { publicationScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  countPublicationsByStatus,
  listPublications,
} from "@/lib/publicacoes/repository";
import { listPublicationsQuerySchema } from "@/lib/publicacoes/validation";
import { isSijConfigured } from "@/lib/sij/config";
import { isResourceEnabled } from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/publicacoes/caixa — publicações importadas (SIJ) do
 * escritório, com filtros, contagem por status e a última sincronização. */
export async function GET(req: NextRequest) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "VIEW",
    );
    // A5.1B: só o que a pessoa pode ver (processo no escopo, ou comunicação
    // distribuída ao seu departamento/responsável); lista e abas iguais.
    const scopeWhere = publicationScopeWhere(scope, scopeCtx);
    const parsed = listPublicationsQuerySchema.safeParse(
      Object.fromEntries(new URL(req.url).searchParams),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Filtros inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const [result, counts, lastRun, configured] = await Promise.all([
      listPublications(tenant.tenantId, parsed.data, prisma, scopeWhere),
      countPublicationsByStatus(tenant.tenantId, prisma, scopeWhere),
      prisma.integrationSyncRun.findFirst({
        where: { tenantId: tenant.tenantId, provider: "SIJ" },
        orderBy: { startedAt: "desc" },
        select: {
          id: true,
          status: true,
          trigger: true,
          startedAt: true,
          finishedAt: true,
          created: true,
          errorMessage: true,
        },
      }),
      isSijConfigured(tenant.tenantId),
    ]);
    return NextResponse.json({
      ...result,
      counts,
      lastRun,
      configured,
      // Feature-043: sem o SIJ no plano a caixa mostra o que já foi gravado,
      // mas não sincroniza; a tela oferece a contratação.
      sijEnabled: isResourceEnabled(tenant.modules, SIJ_RESOURCE),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
