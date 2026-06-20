import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getAgenda } from "@/lib/agenda/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/agenda — prazos + audiências consolidados, por data. */
export async function GET() {
  try {
    await requireAuth();
    const items = await getAgenda();
    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error);
  }
}
