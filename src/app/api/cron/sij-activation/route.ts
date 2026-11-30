/**
 * POST /api/cron/sij-activation (`x-cron-secret`, como os demais crons).
 *
 * 1. Recuperação: reenvia à LeadForge os chamados de ativação que ficaram
 *    pendentes (ponte fora do ar). Não consome o SIJ.
 * 2. Retroativo: com a ingestão central ligada (`SIJ_CENTRAL_SYNC=1`, que é a
 *    autorização de consumo), roda UM retroativo da fila por chamada.
 * Resposta só com números.
 */
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  reconcileVendorDeactivations,
  retryDueActivationTickets,
} from "@/lib/sij/activation";
import { isCentralSijSyncEnabled } from "@/lib/sij/flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sameSecret(received: string | null, expected: string): boolean {
  if (!received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "CRON_DISABLED" },
      { status: 503 },
    );
  }
  if (!sameSecret(request.headers.get("x-cron-secret"), secret)) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }
  try {
    // Assinatura cancelada / reembolso / SIJ fora do plano: pedido de
    // desativação no fornecedor (a equipe confirma; nada é desligado sozinho).
    const deactivations = await reconcileVendorDeactivations();
    const tickets = await retryDueActivationTickets();
    let retro: { status: string } = { status: "DISABLED" };
    if (isCentralSijSyncEnabled()) {
      const { runNextSijRetro } = await import("@/lib/sij/retro");
      const out = await runNextSijRetro();
      retro = { status: out.status };
    }
    return NextResponse.json({ ok: true, deactivations, tickets, retro });
  } catch (error) {
    console.error("[cron/sij-activation] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
