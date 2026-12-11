import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { listEntryPage } from "@/lib/financeiro/finance-repository";
import { listEntriesQuerySchema } from "@/lib/financeiro/validation";
import { EXPORT_MAX_ROWS, entriesToCsv } from "@/lib/financeiro/export-csv";
import type { EntryDTO } from "@/lib/financeiro/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/financeiro/exportar — CSV com os filtros da listagem
 * (sem paginação). Exige finance:EXPORT além da leitura. */
export async function GET(req: NextRequest) {
  try {
    await requireTenantPermission("finance", "EXPORT");
    const { tenant } = await requireTenantPermission("finance", "VIEW");

    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = listEntriesQuerySchema.safeParse(raw);
    if (!parsed.success)
      return invalidInputResponse(parsed.error, "Filtros inválidos.");
    const {
      page: _page,
      pageSize: _size,
      cursor: _cursor,
      ...filters
    } = parsed.data;

    const entries: EntryDTO[] = [];
    let cursor: string | undefined;
    for (;;) {
      const chunk = await listEntryPage(
        { ...filters, pageSize: 100, cursor },
        tenant.tenantId,
      );
      if (chunk.total > EXPORT_MAX_ROWS) {
        return NextResponse.json(
          {
            error: `A exportação passa de ${EXPORT_MAX_ROWS.toLocaleString("pt-BR")} lançamentos. Reduza o período ou use filtros.`,
          },
          { status: 400 },
        );
      }
      entries.push(...chunk.entries);
      if (!chunk.nextCursor) break;
      cursor = chunk.nextCursor;
    }

    return new NextResponse(entriesToCsv(entries), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="financeiro-lancamentos.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
