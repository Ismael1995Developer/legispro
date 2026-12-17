import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getAdapter } from "@/lib/dados/adapters";
import { getImportBatch } from "@/lib/dados/repository";
import {
  parseBatchId,
  requireBatchForEntity,
  assertEntityModule,
  resolveEntityFromSlug,
  xlsxResponse,
} from "@/lib/dados/route-helpers";
import { buildSummaryReportWorkbook } from "@/lib/dados/reports";
import {
  ENTITY_LABELS,
  REVIEW_PREFIX,
  type EntityKind,
} from "@/lib/dados/types";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/** GET /api/painel/dados/[entidade]/importar/[batchId]/relatorio — resumo do resultado, em .xlsx. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user);
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    assertEntityModule(tenant, entityType);
    const batchId = parseBatchId(batchIdParam);
    await requireBatchForEntity(batchId, entityType, tenant.tenantId);
    getAdapter(entityType); // garante que a entidade é válida

    const batch = await getImportBatch(batchId, tenant.tenantId);
    if (!batch)
      return NextResponse.json(
        { error: "Lote não encontrado." },
        { status: 404 },
      );

    const reviewRows = await prisma.dataImportRow.count({
      where: {
        batchId,
        status: "CREATED",
        errorMessage: { startsWith: REVIEW_PREFIX },
      },
    });
    const buffer = await buildSummaryReportWorkbook(
      { ...batch, reviewRows },
      ENTITY_LABELS[entityType as EntityKind],
      batch.user?.name ?? null,
    );
    return xlsxResponse(buffer, `relatorio-importacao-${batchId}.xlsx`);
  } catch (error) {
    return handleApiError(error);
  }
}
