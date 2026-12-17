import { NextRequest, NextResponse } from "next/server";
import { seesWholeBase } from "@/lib/dados/export-scope";
import { requireExportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  agreementAdapter,
  clientAdapter,
  processAdapter,
} from "@/lib/dados/adapters";
import {
  buildFullExportWorkbook,
  workbookToBuffer,
} from "@/lib/dados/workbook";
import {
  findAgreementIdsForExport,
  findClientIdsForExport,
  findProcessIdsForExport,
} from "@/lib/dados/export-queries";
import { recordExportBatch } from "@/lib/dados/repository";
import { xlsxResponse } from "@/lib/dados/route-helpers";
import { isResourceEnabled } from "@/lib/modules/entitlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/painel/dados/exportar-completo — Clientes + Processos + Acordos num único workbook. */
export async function POST(_req: NextRequest) {
  try {
    const user = await requireExportAccess();
    const tenant = await resolveTenantContext(user);
    // A5.1A: a base completa é tudo do escritório — só para quem VÊ tudo
    // (administrador, ou clientes, processos e acordos com escopo "Todos").
    if (!(await seesWholeBase(user))) {
      return NextResponse.json(
        {
          error:
            "A exportação completa é só para quem vê todos os clientes, processos e acordos. Exporte pela lista de cada módulo.",
        },
        { status: 403 },
      );
    }

    // Processos e Acordos só entram se o plano tiver o módulo de Processos;
    // sem ele a planilha sai só com Clientes (a aba vazia continua no arquivo).
    const withProcesses = isResourceEnabled(tenant.modules, "processes");
    const withAgreements = isResourceEnabled(tenant.modules, "agreements");
    const [clientIds, processIds, agreementIds] = await Promise.all([
      findClientIdsForExport({}, tenant.tenantId),
      withProcesses
        ? findProcessIdsForExport({}, tenant.tenantId)
        : Promise.resolve([] as number[]),
      withAgreements
        ? findAgreementIdsForExport({}, tenant.tenantId)
        : Promise.resolve([] as number[]),
    ]);

    const [clientRecords, processRecords, agreementRecords] = await Promise.all(
      [
        Promise.all(
          clientIds.map((id) => clientAdapter.getById(id, tenant.tenantId)),
        ),
        Promise.all(
          processIds.map((id) => processAdapter.getById(id, tenant.tenantId)),
        ),
        Promise.all(
          agreementIds.map((id) =>
            agreementAdapter.getById(id, tenant.tenantId),
          ),
        ),
      ],
    );

    function notNull<T>(value: T | null): value is T {
      return value != null;
    }

    const entries = [
      {
        adapter: clientAdapter,
        rows: clientRecords
          .filter(notNull)
          .map((r) => clientAdapter.toExportRow(r)),
      },
      {
        adapter: processAdapter,
        rows: processRecords
          .filter(notNull)
          .map((r) => processAdapter.toExportRow(r)),
      },
      {
        adapter: agreementAdapter,
        rows: agreementRecords
          .filter(notNull)
          .map((r) => agreementAdapter.toExportRow(r)),
      },
    ];

    const workbook = await buildFullExportWorkbook(entries, tenant.tenantId);
    const buffer = await workbookToBuffer(workbook);
    const fileName = "base-completa-exportada.xlsx";
    const totalRows = entries.reduce((sum, e) => sum + e.rows.length, 0);

    await recordExportBatch({
      entityType: "Full",
      fileName,
      filters: {},
      rowCount: totalRows,
      userId: user.id,
      tenantId: tenant.tenantId,
    });

    return xlsxResponse(buffer, fileName);
  } catch (error) {
    return handleApiError(error);
  }
}
