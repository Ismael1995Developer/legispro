import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import { mensagemFalhaMonitoramento } from "@/lib/ui/termos-juridicos";
import { handleApiError } from "@/lib/api";
import { addDaysToDateKey, saoPauloDateKey } from "@/lib/datas";
import { getSijConfig } from "@/lib/sij/config";
import { fetchSijCases, SijApiError } from "@/lib/sij/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — teste de conexão com o token DO ESCRITÓRIO: UMA consulta pequena
 * (7 dias, 1 item). Não grava nada. */
export async function POST() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    assertResourceEnabled(tenant.modules, "processes");
    // Feature-043: SIJ só com o módulo no plano (Plus/Premium ou extra).
    assertResourceEnabled(tenant.modules, SIJ_RESOURCE);
    const config = await getSijConfig(tenant.tenantId);
    if (!config) {
      return NextResponse.json({
        ok: false,
        message:
          "O monitoramento jurídico ainda não foi configurado para este escritório.",
      });
    }
    const dateTo = saoPauloDateKey();
    try {
      const response = await fetchSijCases(
        { dateFrom: addDaysToDateKey(dateTo, -7), dateTo, pageSize: 1 },
        config,
        { retryBaseMs: 300 },
      );
      return NextResponse.json({
        ok: true,
        officeName: response.officeName ?? null,
        totalLast7Days: response.pagination.total,
      });
    } catch (error) {
      if (error instanceof SijApiError) {
        return NextResponse.json({
          ok: false,
          message: mensagemFalhaMonitoramento(error.code),
        });
      }
      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
