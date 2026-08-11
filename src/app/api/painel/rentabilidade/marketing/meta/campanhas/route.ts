import { NextRequest, NextResponse } from "next/server";
import { requireProfitabilityAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { parseRentabilidadeQuery } from "@/lib/rentabilidade/query-params";
import { getMetaCampaignPerformance } from "@/lib/rentabilidade/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireProfitabilityAccess();
    const parsed = parseRentabilidadeQuery(new URL(req.url));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const campaigns = await getMetaCampaignPerformance(parsed.range);
    return NextResponse.json({ campaigns });
  } catch (error) {
    return handleApiError(error);
  }
}
