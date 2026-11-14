import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { revokeUserSessions } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Invalida todos os tokens emitidos até agora, sem alterar a senha (Épico 32). */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    await revokeUserSessions(numId, user.id, tenant.tenantId, user.role);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
