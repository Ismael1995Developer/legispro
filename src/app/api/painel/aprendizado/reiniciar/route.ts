import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireTenant } from "@/lib/tenant/context";
import { getLearning, resetUserLearning } from "@/lib/aprendizado/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST — "Reiniciar aprendizado" da PRÓPRIA pessoa: apaga o progresso dela
 * neste escritório e religa as orientações. Não mexe em mais ninguém. (O
 * reinício do escritório inteiro só acontece por nova contratação confirmada:
 * `lib/aprendizado/hiring.ts`.)
 */
export async function POST() {
  try {
    const { user, tenant } = await requireTenant();
    await resetUserLearning(tenant.tenantId, user.id);
    return NextResponse.json(await getLearning(tenant.tenantId, user.id), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
