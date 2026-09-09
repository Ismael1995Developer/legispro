import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { markRemindersShown } from "@/lib/reminders/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Marca uma lista de lembretes como "mostrados agora" — usado pelo popup
 * consolidado ao fechar, pra não reabrir sozinho no mesmo dia (Épico 17).
 * Nunca resolve: "visto" ≠ "resolvido" (Épico 16). */
export async function POST(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("reminders", "VIEW");
    const body = await req.json();
    const ids = Array.isArray(body?.ids)
      ? body.ids.filter(
          (id: unknown): id is number =>
            typeof id === "number" && Number.isInteger(id) && id > 0,
        )
      : [];
    await markRemindersShown(ids, tenant.tenantId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
