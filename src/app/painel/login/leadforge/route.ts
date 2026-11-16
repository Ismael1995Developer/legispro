/**
 * "Entrar com LeadForge" (Feature-033.D2): leva o titular ao endereço da
 * LeadForge que emite o link de acesso de uso único. Sem `LEADFORGE_BRIDGE_URL`
 * válida, volta ao login com um aviso: nunca redireciona para um valor solto.
 */
import { NextRequest, NextResponse } from "next/server";

import { leadforgeEntryUrl } from "@/lib/platform/leadforge-entry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const target = leadforgeEntryUrl();
  if (!target) {
    return NextResponse.redirect(
      new URL("/painel/login?acesso=indisponivel", request.url),
      303,
    );
  }
  return NextResponse.redirect(target, 303);
}
