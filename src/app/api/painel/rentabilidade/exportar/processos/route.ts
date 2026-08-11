import { NextRequest, NextResponse } from "next/server";
import { requireProfitabilityAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { xlsxResponse } from "@/lib/dados/route-helpers";
import { parseRentabilidadeQuery } from "@/lib/rentabilidade/query-params";
import { getProcessProfitability } from "@/lib/rentabilidade/repository";
import { buildProcessProfitabilityWorkbook } from "@/lib/rentabilidade/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireProfitabilityAccess();
    const parsed = parseRentabilidadeQuery(new URL(req.url));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const rows = await getProcessProfitability(parsed.range, parsed.filters);
    const buffer = await buildProcessProfitabilityWorkbook(rows);
    return xlsxResponse(buffer, "rentabilidade-processos.xlsx");
  } catch (error) {
    return handleApiError(error);
  }
}
