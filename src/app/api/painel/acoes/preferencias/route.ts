import { NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { actionBoardPreferencesPatchSchema } from "@/lib/acoes/board-preferences";
import {
  getActionBoardPreferences,
  saveActionBoardPreferences,
} from "@/lib/acoes/board-preferences-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

/** A5.1C — preferência de exibição do quadro, deste usuário NESTE escritório. */
export async function GET() {
  try {
    const { user, tenant } = await requireTenantPermission("actions", "VIEW");
    const preferences = await getActionBoardPreferences(
      user.id,
      tenant.tenantId,
    );
    return NextResponse.json({ preferences }, { headers });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Grava só o que veio. O escritório e o usuário saem da sessão, nunca do corpo. */
export async function PATCH(request: Request) {
  try {
    const { user, tenant } = await requireTenantPermission("actions", "VIEW");
    const parsed = actionBoardPreferencesPatchSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Preferência inválida." },
        { status: 400 },
      );
    }
    const preferences = await saveActionBoardPreferences(
      user.id,
      tenant.tenantId,
      parsed.data,
    );
    return NextResponse.json({ preferences }, { headers });
  } catch (error) {
    return handleApiError(error);
  }
}
