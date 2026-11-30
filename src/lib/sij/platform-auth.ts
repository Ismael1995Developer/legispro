/** Autenticação de máquina das rotas `/api/platform/sij/*` (ponte LeadForge),
 * no mesmo padrão das demais: segredo ausente = 503; inválido = 401. */
import { NextResponse } from "next/server";
import {
  isValidPlatformSecret,
  platformSecretConfigured,
} from "@/lib/modules/platform-secret";

export function platformGuard(request: Request): NextResponse | null {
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
  return null;
}
