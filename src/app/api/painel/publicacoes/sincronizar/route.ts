import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import { handleApiError } from "@/lib/api";
import { syncSijPublications } from "@/lib/publicacoes/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/painel/publicacoes/sincronizar — "Sincronizar agora" (Admin
 * humano do escritório). Mesmo núcleo do cron; execução simultânea volta
 * `SKIPPED`. */
export async function POST() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    assertResourceEnabled(tenant.modules, "processes");
    // Feature-043: SIJ só com o módulo no plano (Plus/Premium ou extra).
    assertResourceEnabled(tenant.modules, SIJ_RESOURCE);
    const result = await syncSijPublications({
      tenantId: tenant.tenantId,
      trigger: "MANUAL",
      actorId: user.id,
    });
    if (
      result.skippedReason === "NOT_CONFIGURED" ||
      result.skippedReason === "PAUSED" ||
      result.skippedReason === "NO_OAB"
    ) {
      return NextResponse.json(
        { error: result.errorMessage, result },
        { status: 503 },
      );
    }
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
