import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { syncAgendaToGoogle } from "@/lib/integracoes/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — envia os próximos prazos/audiências para o Google Agenda (admin). */
export async function POST() {
  try {
    await requireAdmin();
    const created = await syncAgendaToGoogle();
    return NextResponse.json({ created });
  } catch (error) {
    return handleApiError(error);
  }
}
