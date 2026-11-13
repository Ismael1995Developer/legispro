/**
 * Ponte LeadForge → Legispro: status do SIJ (token da plataforma).
 *
 * GET /api/platform/sij/status — autenticação de máquina (`x-platform-secret`).
 * Sem o segredo configurado a rota fica desativada (503). Só status; nunca o
 * token nem conteúdo de publicação.
 */
import { NextRequest, NextResponse } from "next/server";
import {
  isValidPlatformSecret,
  platformSecretConfigured,
} from "@/lib/modules/platform-secret";
import { checkSijStatus } from "@/lib/sij/status";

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
  if (
    !isValidPlatformSecret(request.headers.get("x-platform-secret"), secret)
  ) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }
  return NextResponse.json({ ok: true, sij: await checkSijStatus() });
}
