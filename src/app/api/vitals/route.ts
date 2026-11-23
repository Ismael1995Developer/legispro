/**
 * POST /api/vitals — Web Vitals reais do navegador (Feature-046.9).
 *
 * ROTA PÚBLICA POR DECISÃO: quem envia é o navegador de qualquer visitante,
 * com `sendBeacon` (corpo `text/plain`). Só aceita LCP, INP e CLS validados;
 * limite por IP; corpo pequeno; resposta 204 sem conteúdo. Nada de dado
 * pessoal (ver `lib/web-vitals/repository.ts`).
 */
import { NextRequest, NextResponse } from "next/server";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import { recordWebVital, webVitalSchema } from "@/lib/web-vitals/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 2_000;

export async function POST(request: NextRequest) {
  if (isRateLimited(`vitals:${getClientIp(request)}`, 60_000, 30)) {
    return new NextResponse(null, { status: 429 });
  }
  const text = await request.text().catch(() => "");
  if (!text || text.length > MAX_BODY) {
    return new NextResponse(null, { status: 400 });
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const parsed = webVitalSchema.safeParse(body);
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  try {
    await recordWebVital(parsed.data);
  } catch {
    // Medição é acessória: falha ao gravar nunca vira erro para o visitante.
  }
  return new NextResponse(null, { status: 204 });
}
