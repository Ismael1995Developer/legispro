import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { fetchPublicacoes } from "@/lib/djen/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/publicacoes — intimações/publicações do DJEN (pela OAB). */
export async function GET(req: NextRequest) {
  try {
    await requireAuth();
    const limit = Math.min(
      50,
      Math.max(5, Number(new URL(req.url).searchParams.get("limit")) || 15),
    );
    const publicacoes = await fetchPublicacoes(limit);
    return NextResponse.json({ publicacoes });
  } catch (error) {
    return handleApiError(error);
  }
}
