import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { revokeUserSessions } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Invalida todos os tokens emitidos até agora, sem alterar a senha (Épico 32). */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const { user } = await requirePermission("users", "MANAGE");
    const { id } = await params;
    const numId = parsePositiveId(id);
    await revokeUserSessions(numId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
