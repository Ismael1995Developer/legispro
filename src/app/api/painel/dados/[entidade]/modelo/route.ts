import { NextRequest } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getAdapter } from "@/lib/dados/adapters";
import { buildTemplateWorkbook, workbookToBuffer } from "@/lib/dados/workbook";
import {
  assertEntityModule,
  resolveEntityFromSlug,
  xlsxResponse,
} from "@/lib/dados/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string }> };

/** GET /api/painel/dados/[entidade]/modelo — baixa o modelo .xlsx oficial da entidade. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user);
    const entityType = resolveEntityFromSlug((await params).entidade);
    assertEntityModule(tenant, entityType);
    const adapter = getAdapter(entityType);
    const workbook = await buildTemplateWorkbook(adapter, tenant.tenantId);
    const buffer = await workbookToBuffer(workbook);
    return xlsxResponse(
      buffer,
      `modelo-${adapter.sheetName.toLowerCase()}.xlsx`,
    );
  } catch (error) {
    return handleApiError(error);
  }
}
