/**
 * Bloco A2 — POST /api/platform/sij/backfill (`x-platform-secret`).
 *
 * Copia para `MonitoredOab` as OABs que já existem (usuários, advogados
 * parceiros e a lista do DJEN) de todos os escritórios. Idempotente: pode
 * rodar de novo sem duplicar nem alterar linha existente. Nunca marca SIJ:
 * tudo entra como NONE; a ativação é decisão da plataforma, OAB a OAB.
 * Resposta só com contagens.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { platformGuard } from "@/lib/sij/platform-auth";
import { backfillMonitoredOabs } from "@/lib/sij/monitored-oab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = platformGuard(request);
  if (denied) return denied;
  try {
    const tenants = await prisma.tenant.findMany({
      select: { id: true },
      orderBy: { id: "asc" },
    });
    let created = 0;
    let candidates = 0;
    for (const tenant of tenants) {
      const result = await backfillMonitoredOabs(prisma, tenant.id);
      created += result.created;
      candidates += result.candidates;
    }
    return NextResponse.json({
      ok: true,
      tenants: tenants.length,
      candidates,
      created,
    });
  } catch (error) {
    console.error("[platform/sij/backfill] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
