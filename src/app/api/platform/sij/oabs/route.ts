/**
 * Bloco A2 — ponte LeadForge → LegisPro: fila de OABs do SIJ.
 *
 * GET /api/platform/sij/oabs?status=REQUESTED — `x-platform-secret`.
 * Só UF, número, escritório (slug), status e datas: o que a plataforma precisa
 * para cadastrar a OAB na conta do fornecedor. Nenhum nome ou conteúdo.
 */
import { NextRequest, NextResponse } from "next/server";
import { platformGuard } from "@/lib/sij/platform-auth";
import {
  listOabsForPlatform,
  SIJ_OAB_STATUSES,
  type SijOabStatus,
} from "@/lib/sij/monitored-oab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const denied = platformGuard(request);
  if (denied) return denied;
  const status = request.nextUrl.searchParams.get("status");
  if (status && !SIJ_OAB_STATUSES.includes(status as SijOabStatus)) {
    return NextResponse.json(
      { ok: false, error: "INVALID_STATUS" },
      { status: 400 },
    );
  }
  try {
    const oabs = await listOabsForPlatform(
      (status as SijOabStatus | null) ?? undefined,
    );
    return NextResponse.json({ ok: true, oabs });
  } catch (error) {
    console.error("[platform/sij/oabs] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
