import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { resolveTenantContext } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { isGoogleConnected } from "@/lib/integracoes/google";
import { syncAllToGoogle } from "@/lib/agenda/google-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST — sincroniza prazos, audiências e agendamentos confirmados com o Google
 * Agenda. Idempotente: atualiza os eventos já criados em vez de duplicar.
 */
export async function POST() {
  try {
    const user = await requireAdmin();
    const tenant = await resolveTenantContext(user.id);
    if (!(await isGoogleConnected(tenant.tenantId))) {
      return NextResponse.json(
        { error: "Google Agenda não conectado." },
        { status: 400 },
      );
    }
    const result = await syncAllToGoogle(tenant.tenantId);
    return NextResponse.json({
      ...result,
      created: result.created + result.updated, // compat: total sincronizado
    });
  } catch (error) {
    return handleApiError(error);
  }
}
