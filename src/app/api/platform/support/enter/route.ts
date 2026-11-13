/**
 * Entrada de suporte do Master da LeadForge (Feature-030).
 *
 * GET /api/platform/support/enter?token=…
 *
 * A LeadForge emite o token (HMAC com LEGISPRO_PLATFORM_SECRET, 60–120 s, uso
 * único) depois de o Master escolher o escritório. Aqui: confere, grava a
 * entrada e abre uma sessão SOMENTE LEITURA de 1 h no escritório escolhido.
 * Sem o segredo configurado a rota fica desativada (503).
 */
import { NextRequest, NextResponse } from "next/server";
import { setSupportSessionCookie } from "@/lib/auth";
import { platformSecretConfigured } from "@/lib/modules/platform-secret";
import { consumeSupportToken } from "@/lib/platform/support-entry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = platformSecretConfigured();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "PLATFORM_BRIDGE_DISABLED" },
      { status: 503 },
    );
  }
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await consumeSupportToken(token, secret);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status },
    );
  }
  await setSupportSessionCookie({
    userId: result.user.id,
    email: result.user.email,
    role: result.user.role,
    support: { tenantId: result.tenantId, entryId: result.entryId },
  });
  return NextResponse.redirect(new URL("/painel", request.url), 303);
}
