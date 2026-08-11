import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { resetUserPassword } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Gera senha temporária, força troca no próximo login e revoga sessões (Épico 36). */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    const tempPassword = await resetUserPassword(numId, user.id);
    return NextResponse.json({ tempPassword });
  } catch (error) {
    return handleApiError(error);
  }
}
