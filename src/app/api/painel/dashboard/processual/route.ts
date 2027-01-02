import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { dashboardAccessFor } from "@/lib/dashboard/access";
import { computeProcessTracking } from "@/lib/dashboard/processual-repository";
import { resolveDashboardPeriod } from "@/lib/dashboard/period";
import { processTrackingQuerySchema } from "@/lib/dashboard/validation";
import { SIJ_RESOURCE } from "@/lib/modules/catalog";
import { isResourceEnabled } from "@/lib/modules/entitlements";
import { observeHandler } from "@/lib/runtime/traffic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/dashboard/processual — "Acompanhamento processual"
 * (?kind=month|quarter|year&year=&month=&quarter=&area=). Cada número segue
 * a permissão e o escopo da pessoa; sem acesso, vem nulo. */
export async function GET(req: NextRequest) {
  return observeHandler(async () => {
    try {
      const { user, tenant } = await requireTenantPermission(
        "dashboard",
        "VIEW",
      );
      const parsed = processTrackingQuerySchema.safeParse(
        Object.fromEntries(new URL(req.url).searchParams.entries()),
      );
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Filtros inválidos", issues: parsed.error.issues },
          { status: 400 },
        );
      }
      const { area, ...period } = parsed.data;
      const data = await computeProcessTracking({
        range: resolveDashboardPeriod(period),
        tenantId: tenant.tenantId,
        access: await dashboardAccessFor(user),
        monitoring: isResourceEnabled(tenant.modules, SIJ_RESOURCE),
        area,
      });
      return NextResponse.json(data, {
        headers: { "Cache-Control": "private, no-store" },
      });
    } catch (error) {
      return handleApiError(error);
    }
  });
}
