import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPendingMigrations } from "@/lib/runtime/pending-migrations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Healthcheck do container (Fase 1.3A/DEPLOY-7) — usado pelo
 * `deploy/legispro/docker-compose.yml`. Rota pública de propósito (sem
 * `requireAuth`/sessão: um `healthcheck` do Docker não tem cookie), mas
 * NUNCA expõe `DATABASE_URL`, versão de dependência, segredo ou stack
 * trace — em falha, responde só `{status:"error"}` com 503; o motivo real
 * fica só no log do servidor (`console.error`), nunca na resposta.
 *
 * Feature-031.6: além do banco, falha (503) quando a imagem traz migration
 * que o banco ainda não aplicou. Responde só a CONTAGEM, nunca os nomes.
 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    console.error("[health] banco indisponível:", error);
    return NextResponse.json({ status: "error" }, { status: 503 });
  }

  try {
    const pending = await getPendingMigrations();
    if (pending && pending.length > 0) {
      console.error(
        `[health] ${pending.length} migration(s) pendente(s): ${pending.join(", ")}`,
      );
      return NextResponse.json(
        { status: "migrations_pending", pending: pending.length },
        { status: 503 },
      );
    }
  } catch (error) {
    // Não conseguir CONFERIR não é prova de pendência: não derruba o health.
    console.error("[health] não foi possível conferir as migrations:", error);
  }

  return NextResponse.json({ status: "ok" });
}
