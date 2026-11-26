/**
 * Ponte LeadForge → Legispro: folga do servidor.
 *
 * GET /api/platform/capacity — autenticação de máquina (`x-platform-secret`).
 * Sem o segredo a rota fica desativada (503). Não devolve nome, e-mail nem id.
 */

import { NextRequest, NextResponse } from "next/server";
import {
  isValidPlatformSecret,
  platformSecretConfigured,
} from "@/lib/modules/platform-secret";
import { readLiveCapacity } from "@/lib/runtime/capacity";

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
  const capacity = await readLiveCapacity();
  return NextResponse.json(
    { ok: true, capacity },
    { headers: { "Cache-Control": "no-store" } },
  );
}
