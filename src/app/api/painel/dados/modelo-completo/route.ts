import { NextRequest } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { ALL_ADAPTERS } from "@/lib/dados/adapters";
import {
  buildFullTemplateWorkbook,
  workbookToBuffer,
} from "@/lib/dados/workbook";
import { xlsxResponse, assertFullBaseModules } from "@/lib/dados/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/dados/modelo-completo — modelo único com Clientes + Processos + Acordos. */
export async function GET(_req: NextRequest) {
  try {
    const user = await requireImportAccess();
    const tenant = await resolveTenantContext(user);
    assertFullBaseModules(tenant);
    const workbook = await buildFullTemplateWorkbook(
      ALL_ADAPTERS,
      tenant.tenantId,
    );
    const buffer = await workbookToBuffer(workbook);
    return xlsxResponse(buffer, "modelo-completo.xlsx");
  } catch (error) {
    return handleApiError(error);
  }
}
