/**
 * Pulso do painel. Só grava que este usuário autenticado está aqui.
 * A resposta não devolve quem está online.
 */

import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import { recordPresence } from "@/lib/runtime/presence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  const ip = getClientIp(request);
  if (isRateLimited(`presenca:${user.id}:${ip}`, 60_000, 4)) {
    return new NextResponse(null, { status: 204 });
  }
  recordPresence(String(user.id));
  return new NextResponse(null, { status: 204 });
}
