import { NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getDashboard } from "@/lib/dashboard/repository";
import { dashboardAccessFor } from "@/lib/dashboard/access";
import { observeHandler } from "@/lib/runtime/traffic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/dashboard — KPIs + resumo financeiro + listas do painel. */
export async function GET() {
  return observeHandler(async () => {
    try {
      const { user, tenant } = await requireTenantPermission(
        "dashboard",
        "VIEW",
      );
      // A5.1B: cada número e cada lista seguem a permissão e o escopo do
      // próprio recurso; o financeiro, só para quem vê o financeiro inteiro.
      const data = await getDashboard(
        tenant.tenantId,
        new Date(),
        await dashboardAccessFor(user),
      );
      return NextResponse.json(data, {
        headers: { "Cache-Control": "private, no-store" },
      });
    } catch (error) {
      return handleApiError(error);
    }
  });
}
