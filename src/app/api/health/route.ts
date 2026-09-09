import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Healthcheck do container (Fase 1.3A/DEPLOY-7) — usado pelo
 * `deploy/legispro/docker-compose.yml`. Rota pública de propósito (sem
 * `requireAuth`/sessão: um `healthcheck` do Docker não tem cookie), mas
 * NUNCA expõe `DATABASE_URL`, versão de dependência, segredo ou stack
 * trace — em falha, responde só `{status:"error"}` com 503; o motivo real
 * fica só no log do servidor (`console.error`), nunca na resposta.
 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[health] banco indisponível:", error);
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}
