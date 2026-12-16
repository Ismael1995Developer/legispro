import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getAdapter } from "@/lib/dados/adapters";
import { prisma } from "@/lib/prisma";
import {
  parseBatchId,
  requireBatchForEntity,
  assertEntityModule,
  resolveEntityFromSlug,
  xlsxResponse,
} from "@/lib/dados/route-helpers";
import { buildErrorReportWorkbook } from "@/lib/dados/reports";
import { errorOrReviewRowsWhere, type EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/** GET /api/painel/dados/[entidade]/importar/[batchId]/relatorio-erros — só as linhas com erro, mesmas colunas do modelo. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user);
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    assertEntityModule(tenant, entityType);
    const batchId = parseBatchId(batchIdParam);
    await requireBatchForEntity(batchId, entityType, tenant.tenantId);
    const adapter = getAdapter(entityType as EntityKind);

    const rows = await prisma.dataImportRow.findMany({
      // Erros e linhas importadas para revisar (Feature-025.8). O lote já foi
      // conferido no escritório por `requireBatchForEntity`.
      where: errorOrReviewRowsWhere(batchId),
      orderBy: { rowNumber: "asc" },
    });
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Este lote não tem linhas com erro." },
        { status: 404 },
      );
    }

    const buffer = await buildErrorReportWorkbook(adapter, rows);
    return xlsxResponse(buffer, `erros-importacao-${batchId}.xlsx`);
  } catch (error) {
    return handleApiError(error);
  }
}
