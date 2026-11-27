import { NextResponse } from "next/server";
import { clearSessionCookie, getSession, revokeSession } from "@/lib/auth";
import { clearActiveTenantCookie } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    // SEC-007: lê o token ANTES de apagar o cookie e o revoga no servidor.
    // O cookie é apagado mesmo se a revogação falhar (o erro sobe e é logado).
    const session = await getSession();
    await clearSessionCookie();
    await clearActiveTenantCookie();
    if (session) await revokeSession(session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
