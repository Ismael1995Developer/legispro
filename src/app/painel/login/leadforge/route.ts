/**
 * "Entrar com LeadForge" (Feature-033.D2): leva o titular ao endereço da
 * LeadForge que emite o link de acesso de uso único. A base vem de
 * `LEADFORGE_BRIDGE_URL` (a mesma da ponte), só https (ou http em loopback).
 * Sem ela, volta ao login com um aviso: nunca redireciona para um valor solto.
 */
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Origem segura da LeadForge, ou `null`. */
export function leadforgeEntryUrl(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = env.LEADFORGE_BRIDGE_URL?.trim().replace(/\/+$/, "");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const loopback =
      url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) {
      return null;
    }
    return `${url.origin}/api/saas/legispro/entrar`;
  } catch {
    return null;
  }
}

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
