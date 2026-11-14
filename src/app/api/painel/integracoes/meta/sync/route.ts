import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { metaAdsProvider } from "@/lib/marketing/meta-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST — dispara uma sincronização com a Meta (Épico 41: botão "Sincronizar
 * agora"). Roda dentro da própria requisição (sem fila/job) — no volume de
 * uma única conta de anúncios de um escritório deste porte isso conclui em
 * segundos; ver docs/integrations/meta-ads.md sobre mover para um job se o
 * volume crescer.
 */
export async function POST() {
  try {
    const user = await requirePlatformAdmin();
    const result = await metaAdsProvider.syncAll(user.id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
