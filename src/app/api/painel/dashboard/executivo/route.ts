import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { dashboardAccessFor, seesWholeOffice } from "@/lib/dashboard/access";
import { handleApiError } from "@/lib/api";
import { getExecutiveDashboard } from "@/lib/dashboard/executive-repository";
import { executivePeriodQuerySchema } from "@/lib/dashboard/validation";
import { observeHandler } from "@/lib/runtime/traffic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/dashboard/executivo — camada executiva do Dashboard
 * (financeiro, comercial, séries temporais, estimativa), recortada pelo
 * filtro global de período (?kind=month|quarter|year&year=&month=&quarter=). */
export async function GET(req: NextRequest) {
  return observeHandler(async () => {
    try {
      const { user, tenant } = await requireTenantPermission(
        "dashboard",
        "VIEW",
      );
      // A5.1B: a camada executiva é o escritório inteiro (receita, séries,
      // totais). Só para quem vê clientes, processos e financeiro inteiros;
      // os demais usam os números do próprio escopo (painel operacional).
      if (!seesWholeOffice(await dashboardAccessFor(user))) {
        return NextResponse.json(
          { error: "Visão executiva restrita a quem vê todo o escritório." },
          { status: 403 },
        );
      }
      const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
      const parsed = executivePeriodQuerySchema.safeParse(raw);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Período inválido", issues: parsed.error.issues },
          { status: 400 },
        );
      }
      const data = await getExecutiveDashboard(parsed.data, tenant.tenantId);
      return NextResponse.json(data, {
        headers: { "Cache-Control": "private, no-store" },
      });
    } catch (error) {
      return handleApiError(error);
    }
  });
}
