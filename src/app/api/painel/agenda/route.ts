import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getAgenda } from "@/lib/agenda/repository";
import { getGoogleStatus } from "@/lib/integracoes/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/agenda — prazos + audiências consolidados, por data. */
export async function GET(req: NextRequest) {
  try {
    await requirePermission("agenda", "VIEW");
    const clientId =
      Number(new URL(req.url).searchParams.get("clientId")) || undefined;
    const [items, google] = await Promise.all([
      getAgenda(clientId),
      getGoogleStatus(),
    ]);
    return NextResponse.json({ items, google });
  } catch (error) {
    return handleApiError(error);
  }
}
