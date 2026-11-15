/**
 * Entrada do titular pela LeadForge (Feature-033.D2).
 *
 * GET /api/platform/owner/enter?token=…
 *
 * A LeadForge emite o token (HMAC com `${LEGISPRO_PLATFORM_SECRET}:owner`, 5
 * min, uso único, amarrado ao usuário e ao escritório) quando o titular clica
 * em "Abrir LegisPro". Aqui: confere, grava o `jti` e abre a sessão NORMAL do
 * titular no escritório dele. Sem o segredo configurado a rota fica
 * desativada (503). Qualquer falha manda para a tela de login, sem dizer o
 * motivo exato na URL.
 */
import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";
import { platformSecretConfigured } from "@/lib/modules/platform-secret";
import { consumeOwnerToken } from "@/lib/platform/owner-entry";
import { setActiveTenantCookie } from "@/lib/tenant/context";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const secret = platformSecretConfigured();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "PLATFORM_BRIDGE_DISABLED" },
      { status: 503, headers: NO_STORE },
    );
  }
  if (isRateLimited(`owner-enter:${getClientIp(request)}`, 60_000, 20)) {
    return NextResponse.json(
      { ok: false, error: "RATE_LIMITED" },
      { status: 429, headers: NO_STORE },
    );
  }
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const result = await consumeOwnerToken(token, secret);
  if (!result.ok) {
    return NextResponse.redirect(
      new URL("/painel/login?acesso=leadforge", request.url),
      { status: 303, headers: NO_STORE },
    );
  }
  await setSessionCookie({
    userId: result.user.id,
    email: result.user.email,
    role: result.user.role,
  });
  try {
    await setActiveTenantCookie(result.tenantId);
  } catch {
    // o tenant ativo também sai da resolução normal; não bloqueia a entrada
  }
  return NextResponse.redirect(new URL("/painel", request.url), {
    status: 303,
    headers: NO_STORE,
  });
}
