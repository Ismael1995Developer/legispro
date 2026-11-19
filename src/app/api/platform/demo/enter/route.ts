/**
 * Entrada de DEMONSTRAÇÃO de afiliado da LeadForge (Feature-047.5).
 *
 * GET /api/platform/demo/enter?token=…
 *
 * A LeadForge confere o link pessoal do afiliado (validade, revogação) e emite
 * o token (HMAC com LEGISPRO_PLATFORM_SECRET, 60 s, uso único, finalidade
 * `demo`). Aqui: confere, grava a entrada (`SupportEntry.kind = DEMO`) e abre
 * a mesma sessão SOMENTE LEITURA do suporte, de 1 h, no escritório de
 * demonstração (`LEGISPRO_DEMO_TENANT_SLUG`), como o visitante da demonstração.
 * Sem o segredo ou sem o escritório configurados, a rota fica desativada (503).
 */
import { NextRequest, NextResponse } from "next/server";
import { setSupportSessionCookie } from "@/lib/auth";
import { platformSecretConfigured } from "@/lib/modules/platform-secret";
import { consumeDemoToken } from "@/lib/platform/demo-entry";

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
  const result = await consumeDemoToken(token, secret);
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
    support: { tenantId: result.tenantId, entryId: result.entryId, demo: true },
  });
  return NextResponse.redirect(new URL("/painel", request.url), 303);
}
