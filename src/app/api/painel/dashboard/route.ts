import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getDashboard } from "@/lib/dashboard/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/dashboard — KPIs + resumo financeiro + listas do painel. */
export async function GET() {
  try {
    await requirePermission("dashboard", "VIEW");
    const data = await getDashboard();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
