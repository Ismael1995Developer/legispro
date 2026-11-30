import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { assertResourceEnabled } from "@/lib/modules/entitlements";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import { handleApiError } from "@/lib/api";
import { syncSijPublications } from "@/lib/publicacoes/sync";
import { isCentralSijSyncEnabled } from "@/lib/sij/flags";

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
    // Bloco A1 (MJ-001): com a ingestão central, o botão entrega o que já está
    // na área de preparação para as OABs ATIVAS deste escritório, SEM nova
    // chamada ao fornecedor. A resposta mantém o formato que a tela lê.
    if (isCentralSijSyncEnabled()) {
      const { redistributeSijForTenant } = await import(
        "@/lib/sij/central-sync"
      );
      const central = await redistributeSijForTenant({
        tenantId: tenant.tenantId,
        actorId: user.id,
        trigger: "MANUAL",
      });
      const own = central.tenants.find((t) => t.tenantId === tenant.tenantId);
      const result = {
        status: central.status,
        skippedReason: central.skippedReason,
        counters: own?.counters ?? {
          fetched: 0,
          created: 0,
          updated: 0,
          skipped: 0,
          linked: 0,
          suggested: 0,
          applied: 0,
        },
        errorMessage: central.errorMessage,
      };
      if (central.skippedReason === "NO_ACTIVE_OAB") {
        return NextResponse.json(
          {
            error:
              "Nenhuma OAB deste escritório está ativa no monitoramento jurídico. Peça a ativação em Configurações → OABs e publicações judiciais.",
            result,
          },
          { status: 503 },
        );
      }
      return NextResponse.json({ result });
    }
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
