/**
 * Oferta pública da home. A página em si é estática; o cliente busca isto
 * depois do primeiro HTML, para o preço não entrar no cache da Cloudflare.
 */

import { NextResponse } from "next/server";
import { fetchLandingOffer, readLeadforgeBase } from "@/lib/landing/offer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const result = await fetchLandingOffer();
  return NextResponse.json(
    { result, base: readLeadforgeBase() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
