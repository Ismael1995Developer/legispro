import { NextRequest, NextResponse } from "next/server";
import { requireExportAccess } from "@/lib/auth";
import { requireTenantPermission } from "@/lib/tenant/context";
import { exportScopeFor } from "@/lib/dados/export-scope";
import { handleApiError } from "@/lib/api";
import { getAdapter } from "@/lib/dados/adapters";
import { buildExportWorkbook, workbookToBuffer } from "@/lib/dados/workbook";
import {
  findAgreementIdsForExport,
  findClientIdsForExport,
  findProcessIdsForExport,
} from "@/lib/dados/export-queries";
import { recordExportBatch } from "@/lib/dados/repository";
import { resolveEntityFromSlug, xlsxResponse } from "@/lib/dados/route-helpers";
import { exportarBodySchema } from "@/lib/dados/validation";
import type { EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string }> };

const EXPORT_RESOURCE: Record<EntityKind, string> = {
  Client: "clients",
  Process: "processes",
  Agreement: "agreements",
};

const FINDERS: Record<
  EntityKind,
  (
    filters: Parameters<typeof findClientIdsForExport>[0],
    tenantId: string,
    scopeWhere?: never,
  ) => Promise<number[]>
> = {
  Client: findClientIdsForExport,
  Process: findProcessIdsForExport,
  Agreement: findAgreementIdsForExport,
};

/** POST /api/painel/dados/[entidade]/exportar — filtros (reaproveitando o vocabulário das listagens) + escopo + colunas -> .xlsx. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireExportAccess();
    const entityType = resolveEntityFromSlug(
      (await params).entidade,
    ) as EntityKind;
    // A5.1A: exporta só o que a pessoa pode VER (permissão e escopo do
    // recurso), nunca a base inteira do escritório.
    const resource = EXPORT_RESOURCE[entityType];
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      resource,
      "VIEW",
    );
    const adapter = getAdapter(entityType);

    const raw = await req.json().catch(() => ({}));
    const filters = exportarBodySchema.parse(raw);

    const ids = await exportScopeFor(entityType, scope, scopeCtx, (where) =>
      FINDERS[entityType](filters, tenant.tenantId, where as never),
    );
    if (ids.length === 0) {
      return NextResponse.json(
        { error: "Nenhum registro encontrado com esses filtros." },
        { status: 404 },
      );
    }

    const records = (
      await Promise.all(ids.map((id) => adapter.getById(id, tenant.tenantId)))
    ).filter((r): r is NonNullable<typeof r> => r != null);
    const rows = records.map((r) => adapter.toExportRow(r));

    const exportAdapter = filters.columns?.length
      ? {
          ...adapter,
          columns: adapter.columns.filter((c) =>
            filters.columns!.includes(c.key),
          ),
        }
      : adapter;

    const workbook = await buildExportWorkbook(
      exportAdapter,
      rows,
      tenant.tenantId,
    );
    const buffer = await workbookToBuffer(workbook);
    const fileName = `${adapter.sheetName.toLowerCase()}-exportado.xlsx`;

    await recordExportBatch({
      entityType,
      fileName,
      filters,
      rowCount: rows.length,
      userId: user.id,
      tenantId: tenant.tenantId,
    });

    return xlsxResponse(buffer, fileName);
  } catch (error) {
    return handleApiError(error);
  }
}
