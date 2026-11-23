import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { webVitalsP75 } from "@/lib/web-vitals/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/painel/vitals?dias=7 — p75 de LCP, INP e CLS por página
 * (Feature-046.9). Só o Master da plataforma: é dado do produto inteiro.
 */
export async function GET(request: NextRequest) {
  try {
    await requirePlatformAdmin();
    const raw = Number(request.nextUrl.searchParams.get("dias") ?? 7);
    const days = Number.isInteger(raw) && raw >= 1 && raw <= 30 ? raw : 7;
    return NextResponse.json({ dias: days, paginas: await webVitalsP75(days) });
  } catch (error) {
    return handleApiError(error);
  }
}
